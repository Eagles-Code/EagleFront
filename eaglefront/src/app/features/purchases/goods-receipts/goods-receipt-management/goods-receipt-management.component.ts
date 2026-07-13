import {
  DecimalPipe,
} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
} from '@angular/core/rxjs-interop';
import {
  Router,
} from '@angular/router';
import {
  Subject,
  catchError,
  finalize,
  of,
  switchMap,
} from 'rxjs';
import {
  AuthService,
} from '../../../../core/auth/auth.service';
import {
  I18nService,
} from '../../../../core/i18n/i18n.service';
import {
  TranslatePipe,
} from '../../../../core/i18n/translate.pipe';
import {
  DocumentStatus,
} from '../../../../core/purchases/purchase-order.model';
import type { GoodsReceiptListItemDto } from '../../../../core/purchases/goods-receipt.model';
import {
  authHasGoodsReceiptCreatePermission,
  authHasGoodsReceiptViewPermission,
} from '../../../../core/purchases/goods-receipt-permissions';
import {
  GoodsReceiptsService,
} from '../../../../core/purchases/goods-receipts.service';
import {
  AppButtonComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppStatisticCardComponent,
  AppStatusBadgeComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../../shared/components';
import {
  appTableLazyToPageQuery,
} from '../../../../shared/utils/app-table-lazy.util';

@Component({
  selector: 'app-goods-receipt-management',
  imports: [
    TranslatePipe,
    DecimalPipe,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
    AppButtonComponent,
    AppIconButtonComponent,
    AppListPageComponent,
    AppStatisticCardComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './goods-receipt-management.component.html',
  styleUrl: './goods-receipt-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoodsReceiptManagementComponent {
  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  private readonly api = inject(GoodsReceiptsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  protected readonly DocumentStatus = DocumentStatus;

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<GoodsReceiptListItemDto[]>([]);
  protected readonly totalCount = signal(0);

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'documentNo',
      header: this.i18n.translate('goodsReceiptManagement.colDocumentNo'),
      minWidth: '8rem',
    },
    { field: 'receiptDate', header: this.i18n.translate('goodsReceiptManagement.colDate'), minWidth: '8rem' },
    { field: 'supplier', header: this.i18n.translate('goodsReceiptManagement.colSupplier'), minWidth: '12rem' },
    {
      field: 'purchaseOrderDocumentNo',
      header: this.i18n.translate('goodsReceiptManagement.colPo'),
      minWidth: '8rem',
    },
    {
      field: 'totalQty',
      header: this.i18n.translate('goodsReceiptManagement.colQty'),
      minWidth: '7rem',
      align: 'end',
    },
    { field: 'status', header: this.i18n.translate('goodsReceiptManagement.colStatus'), minWidth: '8rem' },
  ]);

  constructor() {
    this.listRequest
      .pipe(
        switchMap((event) => {
          if (!this.hasViewPermission()) {
            return of({ items: [], pageNumber: 1, pageSize: 10, totalCount: 0, totalPages: 0 });
          }
          this.loading.set(true);
          this.error.set(null);
          this.lastLazy = event;
          const page = appTableLazyToPageQuery(event);
          return this.api.listPaged(page.pageNumber, page.pageSize).pipe(
            catchError(() => {
              this.error.set(this.i18n.translate('goodsReceiptManagement.loadError'));
              return of({ items: [], pageNumber: 1, pageSize: page.pageSize, totalCount: 0, totalPages: 0 });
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
  }

  protected hasViewPermission(): boolean {
    return authHasGoodsReceiptViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasGoodsReceiptCreatePermission(this.auth);
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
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

  protected open(row: GoodsReceiptListItemDto): void {
    void this.router.navigate(['/app/purchases/goods-receipts', row.publicId]);
  }

  protected create(): void {
    void this.router.navigate(['/app/purchases/goods-receipts/new']);
  }
}
