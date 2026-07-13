import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  authHasPurchaseRequestApprovePermission,
  authHasPurchaseRequestEditPermission,
  authHasPurchaseRequestViewPermission,
} from '../../../../core/purchases/purchase-request-permissions';
import { authHasPurchaseOrderCreatePermission } from '../../../../core/purchases/purchase-order-permissions';
import type { RfqDetailDto, RfqItemDto, SupplierQuotationDto } from '../../../../core/purchases/rfq.model';
import { RfqStatus } from '../../../../core/purchases/rfq.model';
import { RfqsService } from '../../../../core/purchases/rfqs.service';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-rfq-detail',
  imports: [
    TranslatePipe,
    DecimalPipe,
    RouterLink,
    FormsModule,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './rfq-detail.component.html',
  styleUrl: './rfq-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RfqDetailComponent {
  private readonly api = inject(RfqsService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  protected readonly RfqStatus = RfqStatus;

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly detail = signal<RfqDetailDto | null>(null);

  protected readonly responseSupplierId = signal('');
  protected readonly linePrices = signal<Record<string, number>>({});

  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    return d
      ? `${this.i18n.translate('rfqDetail.pageTitle')} #${d.documentNo}`
      : this.i18n.translate('rfqDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => null);

  constructor() {
    const id = this.route.snapshot.paramMap.get('publicId');
    if (id) this.load(id);
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseRequestViewPermission(this.auth);
  }

  protected canSubmitResponse(): boolean {
    const d = this.detail();
    return (
      !!d &&
      authHasPurchaseRequestEditPermission(this.auth) &&
      d.status !== RfqStatus.Cancelled &&
      d.status !== RfqStatus.Converted &&
      d.status !== RfqStatus.Approved
    );
  }

  protected canSelectWinner(): boolean {
    const d = this.detail();
    return !!d && authHasPurchaseRequestApprovePermission(this.auth) && d.quotations.length > 0 && d.status !== RfqStatus.Converted;
  }

  protected canConvert(): boolean {
    const d = this.detail();
    return (
      !!d &&
      authHasPurchaseOrderCreatePermission(this.auth) &&
      d.status === RfqStatus.Approved &&
      !d.convertedPurchaseOrderPublicId
    );
  }

  protected productName(item: RfqItemDto): string {
    return this.i18n.lang() === 'en' ? item.productNameEn || item.productNameAr : item.productNameAr || item.productNameEn;
  }

  protected supplierName(q: SupplierQuotationDto): string {
    return this.i18n.lang() === 'en' ? q.supplierNameEn || q.supplierNameAr : q.supplierNameAr || q.supplierNameEn;
  }

  protected statusKey(status: number): string {
    const map: Record<number, string> = {
      [RfqStatus.Draft]: 'rfqManagement.statusDraft',
      [RfqStatus.Sent]: 'rfqManagement.statusSent',
      [RfqStatus.ResponsesReceived]: 'rfqManagement.statusResponses',
      [RfqStatus.Approved]: 'rfqManagement.statusApproved',
      [RfqStatus.Converted]: 'rfqManagement.statusConverted',
      [RfqStatus.Cancelled]: 'rfqManagement.statusCancelled',
    };
    return map[status] ?? 'rfqManagement.statusDraft';
  }

  protected statusClass(status: number): string {
    const map: Record<number, string> = {
      [RfqStatus.Draft]: 'doc-badge--draft',
      [RfqStatus.Sent]: 'doc-badge--sent',
      [RfqStatus.ResponsesReceived]: 'doc-badge--responses',
      [RfqStatus.Approved]: 'doc-badge--approved',
      [RfqStatus.Converted]: 'doc-badge--converted',
      [RfqStatus.Cancelled]: 'doc-badge--cancelled',
    };
    return map[status] ?? 'doc-badge--unknown';
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved') || className.includes('converted')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft') || className.includes('sent') || className.includes('responses')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  protected back(): void {
    void this.router.navigate(['/app/purchases/rfqs']);
  }

  protected setPrice(itemPublicId: string, price: number): void {
    this.linePrices.update((m) => ({ ...m, [itemPublicId]: Number(price) || 0 }));
  }

  protected submitResponse(): void {
    const d = this.detail();
    const supplierId = this.responseSupplierId();
    if (!d || !supplierId) {
      this.error.set(this.i18n.translate('rfqDetail.supplierRequired'));
      return;
    }
    const lines = d.items.map((item) => {
      const unitPrice = this.linePrices()[item.publicId] ?? 0;
      const lineTotal = unitPrice * item.qty;
      return {
        rfqItemPublicId: item.publicId,
        unitPrice,
        discountAmount: 0,
        taxAmount: 0,
        lineTotal,
        netLineTotal: lineTotal,
      };
    });
    if (lines.some((l) => l.unitPrice <= 0)) {
      this.error.set(this.i18n.translate('rfqDetail.pricesRequired'));
      return;
    }
    this.actionBusy.set(true);
    this.error.set(null);
    this.api
      .submitSupplierQuotation({
        rfqPublicId: d.publicId,
        supplierPartnerPublicId: supplierId,
        lines,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.actionBusy.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('rfqDetail.submitError'));
          return of(null);
        }),
      )
      .subscribe((id) => {
        if (!id) return;
        this.message.set(this.i18n.translate('rfqDetail.submitSuccess'));
        this.load(d.publicId);
      });
  }

  protected selectWinner(quotePublicId: string): void {
    const d = this.detail();
    if (!d) return;
    this.actionBusy.set(true);
    this.error.set(null);
    this.api
      .selectWinner(d.publicId, quotePublicId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.actionBusy.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('rfqDetail.selectWinnerError'));
          return EMPTY;
        }),
      )
      .subscribe(() => {
        this.message.set(this.i18n.translate('rfqDetail.selectWinnerSuccess'));
        this.load(d.publicId);
      });
  }

  protected convertToPo(): void {
    const d = this.detail();
    if (!d) return;
    this.actionBusy.set(true);
    this.error.set(null);
    this.api
      .convertToPurchaseOrder(d.publicId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.actionBusy.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('rfqDetail.convertError'));
          return of(null);
        }),
      )
      .subscribe((poId) => {
        if (!poId) return;
        void this.router.navigate(['/app/purchases/orders', poId]);
      });
  }

  private load(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('rfqDetail.loadError'));
          return of(null);
        }),
      )
      .subscribe((detail) => {
        if (!detail) return;
        this.detail.set(detail);
        if (!this.responseSupplierId() && detail.suppliers.length) {
          this.responseSupplierId.set(detail.suppliers[0].supplierPartnerPublicId);
        }
      });
  }
}
