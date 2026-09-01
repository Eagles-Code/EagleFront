import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { CurrencyAmountOnlyPipe } from '../../../../core/currency';
import { DecimalFormatPipe } from '../../../../core/currency';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, effect } from '@angular/core';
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

@Component({
  selector: 'app-goods-receipt-detail',
  imports: [TranslatePipe, DecimalPipe, RouterLink,
    DecimalFormatPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './goods-receipt-detail.component.html',
  styleUrl: './goods-receipt-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoodsReceiptDetailComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(GoodsReceiptsService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  protected readonly DocumentStatus = DocumentStatus;

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);  protected readonly message = signal<string | null>(null);
  protected readonly detail = signal<GoodsReceiptDetailDto | null>(null);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('goodsReceiptDetail.noPermission'), 'goods-receipt-detail-perm-0');
      }
    });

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

  protected back(): void {
    void this.router.navigate(['/app/purchases/goods-receipts']);
  }

  protected post(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    this.actionBusy.set(true);    this.api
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
