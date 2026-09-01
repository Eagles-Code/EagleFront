import { CurrencyAmountPipe } from '../../../core/currency';
import { FormsModule } from '@angular/forms';
import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { authHasSalesInvoiceCreatePermission } from '../../../core/sales/sales-invoice-permissions';
import { resolveSalesInvoiceError } from '../../../core/sales/sales-invoice-error.util';
import { ShiftStatus, type PosShiftListItemDto } from '../../../core/sales/sales-pos.model';
import { SalesPosShiftsService } from '../../../core/sales/sales-pos-shifts.service';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-sales-pos-shifts-management',
  imports: [
    FormsModule,
    RouterLink, TranslatePipe, DatePipe, DecimalPipe,
    AppDateInputComponent,
  
    CurrencyAmountPipe,
  ],
  templateUrl: './sales-pos-shifts-management.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './sales-pos-shifts-management.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesPosShiftsManagementComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly ShiftStatus = ShiftStatus;
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly shiftsApi = inject(SalesPosShiftsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly items = signal<PosShiftListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly pageNumber = signal(1);
  protected readonly pageSize = signal(20);
  protected readonly statusFilter = signal<'all' | 'open' | 'closed'>('all');
  protected readonly branchPublicId = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalCount() / this.pageSize())),
  );

  constructor() {
    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesPosShifts.noPermission'), 'sales-pos-shifts-management-perm-0');
      }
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
    this.pageNumber.set(1);
    this.load();
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageNumber.set(1);
    this.load();
  }

  protected prevPage(): void {
    if (this.pageNumber() <= 1) return;
    this.pageNumber.update((n) => n - 1);
    this.load();
  }

  protected nextPage(): void {
    if (this.pageNumber() >= this.totalPages()) return;
    this.pageNumber.update((n) => n + 1);
    this.load();
  }

  protected closeShift(row: PosShiftListItemDto): void {
    if (row.status !== ShiftStatus.Open) return;
    this.busy.set(true);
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
        this.load();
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
    this.load();
  }

  private load(): void {
    const branchId = this.branchPublicId();
    if (!branchId) return;
    this.loading.set(true);
    const filter = this.statusFilter();
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    this.shiftsApi
      .listPaged({
        branchPublicId: branchId,
        pageNumber: this.pageNumber(),
        pageSize: this.pageSize(),
        status:
          filter === 'open' ? ShiftStatus.Open : filter === 'closed' ? ShiftStatus.Closed : null,
        descending: true,
        fromUtc,
        toUtc,
      })
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError((err) => {
          this.error.set(resolveSalesInvoiceError(err, this.i18n, 'salesPosShifts.loadFailed'));
          return EMPTY;
        }),
      )
      .subscribe((page) => {
        this.items.set(page.items);
        this.totalCount.set(page.totalCount);
      });
  }
}
