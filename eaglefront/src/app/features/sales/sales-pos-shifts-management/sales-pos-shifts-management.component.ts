import { createTransientMessageSignal } from '../../../core/ui/transient-message.util';
import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { authHasSalesInvoiceCreatePermission } from '../../../core/sales/sales-invoice-permissions';
import { resolveSalesInvoiceError } from '../../../core/sales/sales-invoice-error.util';
import { ShiftStatus, type PosShiftListItemDto } from '../../../core/sales/sales-pos.model';
import { SalesPosShiftsService } from '../../../core/sales/sales-pos-shifts.service';
import {
  AppButtonComponent,
  AppListPageComponent,
  AppStatusBadgeComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../shared/components';
import { appTableLazyToPageQuery } from '../../../shared/utils/app-table-lazy.util';

@Component({
  selector: 'app-sales-pos-shifts-management',
  imports: [
    TranslatePipe,
    DatePipe,
    DecimalPipe,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
    AppButtonComponent,
    AppListPageComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './sales-pos-shifts-management.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './sales-pos-shifts-management.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesPosShiftsManagementComponent {
  protected readonly ShiftStatus = ShiftStatus;
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly shiftsApi = inject(SalesPosShiftsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 20,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = createTransientMessageSignal();
  protected readonly items = signal<PosShiftListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly statusFilter = signal<'all' | 'open' | 'closed'>('all');
  protected readonly branchPublicId = signal('');

  protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'code', header: this.i18n.translate('salesPosShifts.colCode'), minWidth: '8rem' },
    { field: 'warehouse', header: this.i18n.translate('salesPosShifts.colWarehouse'), minWidth: '10rem' },
    { field: 'cashier', header: this.i18n.translate('salesPosShifts.colCashier'), minWidth: '10rem' },
    { field: 'openedAt', header: this.i18n.translate('salesPosShifts.colOpenedAt'), minWidth: '9rem' },
    { field: 'closedAt', header: this.i18n.translate('salesPosShifts.colClosedAt'), minWidth: '9rem' },
    {
      field: 'openingBalance',
      header: this.i18n.translate('salesPosShifts.colOpeningBalance'),
      minWidth: '8rem',
      align: 'end',
    },
    { field: 'status', header: this.i18n.translate('salesPosShifts.colStatus'), minWidth: '8rem' },
  ]);

  constructor() {
    this.listRequest
      .pipe(
        switchMap((event) => {
          const branchId = this.branchPublicId();
          if (!branchId || !this.hasPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.lastLazy = event;
          const page = appTableLazyToPageQuery(event);
          const filter = this.statusFilter();
          return this.shiftsApi
            .listPaged({
              branchPublicId: branchId,
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
              status:
                filter === 'open' ? ShiftStatus.Open : filter === 'closed' ? ShiftStatus.Closed : null,
              descending: true,
            })
            .pipe(
              finalize(() => this.loading.set(false)),
              catchError((err) => {
                this.error.set(resolveSalesInvoiceError(err, this.i18n, 'salesPosShifts.loadFailed'));
                return EMPTY;
              }),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.items.set(page.items);
        this.totalCount.set(page.totalCount);
      });

    this.auth
      .loadCurrentUser()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.bootstrap(),
        error: () => this.bootstrap(),
      });
  }

  protected hasPermission(): boolean {
    return authHasSalesInvoiceCreatePermission(this.auth);
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected warehouseLabel(row: PosShiftListItemDto): string {
    return this.i18n.lang() === 'en'
      ? row.warehouseNameEn || row.warehouseNameAr
      : row.warehouseNameAr || row.warehouseNameEn;
  }

  protected cashierLabel(row: PosShiftListItemDto): string {
    return this.i18n.lang() === 'en'
      ? row.cashierNameEn || row.cashierNameAr
      : row.cashierNameAr || row.cashierNameEn;
  }

  protected statusLabel(status: number): string {
    if (status === ShiftStatus.Open) return this.i18n.translate('salesPosShifts.statusOpen');
    if (status === ShiftStatus.Closed) return this.i18n.translate('salesPosShifts.statusClosed');
    return this.i18n.translate('salesPosShifts.statusReconciled');
  }

  protected setStatusFilter(value: 'all' | 'open' | 'closed'): void {
    this.statusFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected openPos(): void {
    void this.router.navigateByUrl('/app/sales/pos');
  }

  protected closeShift(row: PosShiftListItemDto): void {
    if (row.status !== ShiftStatus.Open) return;
    this.busy.set(true);
    this.error.set(null);
    this.success.set(null);
    this.shiftsApi
      .close(row.publicId)
      .pipe(
        finalize(() => this.busy.set(false)),
        catchError((err) => {
          this.error.set(resolveSalesInvoiceError(err, this.i18n, 'salesPosShifts.closeFailed'));
          return EMPTY;
        }),
      )
      .subscribe(() => {
        this.success.set(this.i18n.translate('salesPosShifts.closeSuccess'));
        this.listRequest.next(this.lastLazy);
      });
  }

  private bootstrap(): void {
    const branchId = this.auth.getSessionBranchPublicId()?.trim() ?? '';
    this.branchPublicId.set(branchId);
    if (!branchId) {
      this.error.set(this.i18n.translate('salesPosShifts.branchRequired'));
      this.loading.set(false);
      return;
    }
    this.listRequest.next(this.lastLazy);
  }
}
