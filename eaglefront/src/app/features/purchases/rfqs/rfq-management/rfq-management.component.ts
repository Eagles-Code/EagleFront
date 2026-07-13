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
  authHasPurchaseRequestViewPermission,
} from '../../../../core/purchases/purchase-request-permissions';
import type { RfqListItemDto } from '../../../../core/purchases/rfq.model';
import {
  RfqStatus,
} from '../../../../core/purchases/rfq.model';
import {
  RfqsService,
} from '../../../../core/purchases/rfqs.service';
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
  selector: 'app-rfq-management',
  imports: [
    TranslatePipe,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
    AppButtonComponent,
    AppIconButtonComponent,
    AppListPageComponent,
    AppStatisticCardComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './rfq-management.component.html',
  styleUrl: './rfq-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RfqManagementComponent {
  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  private readonly api = inject(RfqsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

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
  protected readonly rows = signal<RfqListItemDto[]>([]);
  protected readonly totalCount = signal(0);

  protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'documentNo', header: this.i18n.translate('rfqManagement.colDocumentNo'), minWidth: '8rem' },
    { field: 'rfqDate', header: this.i18n.translate('rfqManagement.colDate'), minWidth: '8rem' },
    {
      field: 'purchaseRequestDocumentNo',
      header: this.i18n.translate('rfqManagement.colPr'),
      minWidth: '8rem',
    },
    { field: 'supplierCount', header: this.i18n.translate('rfqManagement.colSuppliers'), minWidth: '6rem' },
    { field: 'winner', header: this.i18n.translate('rfqManagement.colWinner'), minWidth: '10rem' },
    { field: 'status', header: this.i18n.translate('rfqManagement.colStatus'), minWidth: '8rem' },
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
              this.error.set(this.i18n.translate('rfqManagement.loadError'));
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
    return authHasPurchaseRequestViewPermission(this.auth);
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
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

  protected formatDate(dateLike: string): string {
    if (!dateLike) return '—';
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) return '—';
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  protected winnerName(row: RfqListItemDto): string {
    if (!row.winnerSupplierNameAr && !row.winnerSupplierNameEn) return '—';
    return this.i18n.lang() === 'en'
      ? row.winnerSupplierNameEn || row.winnerSupplierNameAr || '—'
      : row.winnerSupplierNameAr || row.winnerSupplierNameEn || '—';
  }

  protected open(row: RfqListItemDto): void {
    void this.router.navigate(['/app/purchases/rfqs', row.publicId]);
  }

  protected create(): void {
    void this.router.navigate(['/app/purchases/rfqs/new']);
  }
}
