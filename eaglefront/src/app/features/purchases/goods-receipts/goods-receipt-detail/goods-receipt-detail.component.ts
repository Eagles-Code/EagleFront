import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { GoodsReceiptDetailDto } from '../../../../core/purchases/goods-receipt.model';
import {
  authHasGoodsReceiptPostPermission,
  authHasGoodsReceiptViewPermission,
} from '../../../../core/purchases/goods-receipt-permissions';
import { GoodsReceiptsService } from '../../../../core/purchases/goods-receipts.service';
import { DocumentStatus } from '../../../../core/purchases/purchase-order.model';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-goods-receipt-detail',
  imports: [
    TranslatePipe,
    DecimalPipe,
    RouterLink,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './goods-receipt-detail.component.html',
  styleUrl: './goods-receipt-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoodsReceiptDetailComponent {
  private readonly api = inject(GoodsReceiptsService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  protected readonly DocumentStatus = DocumentStatus;

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly detail = signal<GoodsReceiptDetailDto | null>(null);

  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    return d
      ? `${this.i18n.translate('goodsReceiptDetail.pageTitle')} #${d.documentNo}`
      : this.i18n.translate('goodsReceiptDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const d = this.detail();
    if (!d) return null;
    return this.i18n.lang() === 'en' ? d.supplierNameEn : d.supplierNameAr;
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('publicId');
    if (id) this.load(id);
  }

  protected hasViewPermission(): boolean {
    return authHasGoodsReceiptViewPermission(this.auth);
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && d.status === DocumentStatus.Draft && authHasGoodsReceiptPostPermission(this.auth);
  }

  protected productName(line: GoodsReceiptDetailDto['lines'][number]): string {
    return this.i18n.lang() === 'en' ? line.productNameEn || line.productNameAr : line.productNameAr || line.productNameEn;
  }

  protected statusKey(status: number): string {
    if (status === DocumentStatus.Posted) return 'goodsReceiptManagement.statusPosted';
    if (status === DocumentStatus.Cancelled) return 'goodsReceiptManagement.statusCancelled';
    return 'goodsReceiptManagement.statusDraft';
  }

  protected statusClass(status: number): string {
    if (status === DocumentStatus.Posted) return 'doc-badge--posted';
    if (status === DocumentStatus.Cancelled) return 'doc-badge--cancelled';
    return 'doc-badge--draft';
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  protected back(): void {
    void this.router.navigate(['/app/purchases/goods-receipts']);
  }

  protected post(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    this.actionBusy.set(true);
    this.error.set(null);
    this.api
      .post(d.publicId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.actionBusy.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('goodsReceiptDetail.postError'));
          return EMPTY;
        }),
      )
      .subscribe(() => {
        this.message.set(this.i18n.translate('goodsReceiptDetail.postSuccess'));
        this.load(d.publicId);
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
          this.error.set(this.i18n.translate('goodsReceiptDetail.loadError'));
          return of(null);
        }),
      )
      .subscribe((detail) => {
        if (detail) this.detail.set(detail);
      });
  }
}
