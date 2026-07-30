import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, catchError, finalize, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { DocumentStatus } from '../../../../core/purchases/purchase-order.model';
import type { GoodsReceiptListItemDto } from '../../../../core/purchases/goods-receipt.model';
import {
  authHasGoodsReceiptCreatePermission,
  authHasGoodsReceiptViewPermission,
} from '../../../../core/purchases/goods-receipt-permissions';
import { GoodsReceiptsService } from '../../../../core/purchases/goods-receipts.service';

@Component({
  selector: 'app-goods-receipt-management',
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './goods-receipt-management.component.html',
  styleUrl: './goods-receipt-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoodsReceiptManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(GoodsReceiptsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  protected readonly DocumentStatus = DocumentStatus;

  protected readonly loading = signal(false);  protected readonly rows = signal<GoodsReceiptListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = 10;
  private readonly reload$ = new Subject<void>();

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize)));

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) return { from: 0, to: 0, idx };
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    const current = this.pageSlice().idx + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(n, start + 4);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('goodsReceiptManagement.noPermission'), 'goods-receipt-management-perm-0');
      }
    });

    this.reload$
      .pipe(
        switchMap(() => {
          this.loading.set(true);          return this.api.listPaged(this.pageIndex() + 1, this.pageSize).pipe(
            catchError(() => {
              this.error.set(this.i18n.translate('goodsReceiptManagement.loadError'));
              return of({ items: [], pageNumber: 1, pageSize: this.pageSize, totalCount: 0, totalPages: 0 });
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.rows.set(page.items);
        this.totalCount.set(page.totalCount);
      });
    this.reload$.next();
  }

  protected hasViewPermission(): boolean {
    return authHasGoodsReceiptViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasGoodsReceiptCreatePermission(this.auth);
  }

  protected supplierName(row: GoodsReceiptListItemDto): string {
    return this.i18n.lang() === 'en' ? row.supplierNameEn || row.supplierNameAr : row.supplierNameAr || row.supplierNameEn;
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

  protected formatDate(dateLike: string): string {
    if (!dateLike) return '—';
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) return '—';
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  protected goPage(p: number): void {
    this.pageIndex.set(Math.max(0, p - 1));
    this.reload$.next();
  }

  protected open(row: GoodsReceiptListItemDto): void {
    void this.router.navigate(['/app/purchases/goods-receipts', row.publicId]);
  }

  protected create(): void {
    void this.router.navigate(['/app/purchases/goods-receipts/new']);
  }

}
