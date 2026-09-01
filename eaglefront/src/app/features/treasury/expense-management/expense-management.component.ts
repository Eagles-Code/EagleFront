import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { DocumentStatus, type DocumentStatusValue } from '../../../core/models/expense.model';
import type { ExpenseListItemDto } from '../../../core/models/expense.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  EXPENSE_PERMISSIONS,
  authHasExpensePermission,
} from '../../../core/treasury/expenses-permissions';
import { ExpensesService } from '../../../core/treasury/expenses.service';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { ExpenseDetailsModalComponent } from '../expense-details-modal/expense-details-modal.component';
import { formatMoney } from '../../partners/partner.util';
import {
  EXPENSE_STATUS_FILTERS,
  canCancelExpense,
  canEditExpense,
  canPostExpense,
  displayExpenseStatusBadgeClass,
  displayExpenseStatusLabelKey,
  expenseStatusFilterKey,
  formatExpenseDate,
  listQueryFromExpenseStatusFilter,
  resolveExpenseError,
  type ExpenseStatusFilter,
} from '../expense.util';

@Component({
  selector: 'app-expense-management',
  imports: [
    FormsModule,
    TranslatePipe, ExpenseDetailsModalComponent,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './expense-management.component.html',
  styleUrl: './expense-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly statusFilters = EXPENSE_STATUS_FILTERS;
  protected readonly expenseStatusFilterKey = expenseStatusFilterKey;
  protected readonly displayExpenseStatusBadgeClass = displayExpenseStatusBadgeClass;
  protected readonly displayExpenseStatusLabelKey = displayExpenseStatusLabelKey;
  protected readonly formatExpenseDate = formatExpenseDate;

  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ExpensesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly branchFilter = signal('');
  protected readonly statusFilter = signal<ExpenseStatusFilter>('all');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<ExpenseListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly detailsPublicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly statDraftCount = signal<number | null>(null);
  protected readonly statPostedCount = signal<number | null>(null);
  protected readonly statPostedAmount = signal<number | null>(null);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('expenseManagement.noPermission'), 'expense-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: this.branchFilter() || null,
              status: listQueryFromExpenseStatusFilter(this.statusFilter()),
              fromUtc,
              toUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveExpenseError(err, this.i18n));
        },
      });

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.statsLoading.set(true);
          const statusFilter = this.statusFilter();
          const statsQueries: {
            draft?: ReturnType<ExpensesService['listPaged']>;
            posted?: ReturnType<ExpensesService['listPaged']>;
            sample?: ReturnType<ExpensesService['listPaged']>;
          } = {};
          if (statusFilter === 'all' || statusFilter === 'draft') {
            statsQueries.draft = this.api.listPaged(
              this.buildStatsListQuery(DocumentStatus.Draft),
            );
          }
          if (statusFilter === 'all' || statusFilter === 'posted') {
            statsQueries.posted = this.api.listPaged(
              this.buildStatsListQuery(DocumentStatus.Posted),
            );
            statsQueries.sample = this.api.listPaged({
              ...this.buildStatsListQuery(DocumentStatus.Posted),
              pageSize: 100,
            });
          }
          if (!statsQueries.draft && !statsQueries.posted) {
            this.statDraftCount.set(0);
            this.statPostedCount.set(0);
            this.statPostedAmount.set(null);
            this.statsLoading.set(false);
            return EMPTY;
          }
          return forkJoin(statsQueries).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (counts) => {
          this.statDraftCount.set(counts.draft?.totalCount ?? 0);
          this.statPostedCount.set(counts.posted?.totalCount ?? 0);
          this.statPostedAmount.set(
            (counts.sample?.items ?? []).reduce((sum, row) => sum + row.amount, 0),
          );
        },
        error: () => {
          this.statDraftCount.set(null);
          this.statPostedCount.set(null);
          this.statPostedAmount.set(null);
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.create);
  }

  protected hasEditPermission(): boolean {
    return authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.edit);
  }

  protected hasApprovePermission(): boolean {
    return authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.approve);
  }

  protected hasDeletePermission(): boolean {
    return authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.delete);
  }

  protected branchLabel(row: ExpenseListItemDto): string {
    return this.i18n.lang() === 'en' ? row.branchNameEn || row.branchNameAr : row.branchNameAr || row.branchNameEn;
  }

  protected categoryLabel(row: ExpenseListItemDto): string {
    return this.i18n.lang() === 'en'
      ? row.expenseCategoryNameEn || row.expenseCategoryNameAr
      : row.expenseCategoryNameAr || row.expenseCategoryNameEn;
  }

  protected money(value: number, code?: string): string {
    const m = formatMoney(value, this.i18n.lang());
    return code ? `${m} ${code}` : m;
  }

  protected canEdit(row: ExpenseListItemDto): boolean {
    return canEditExpense(row.status) && this.hasEditPermission();
  }

  protected canPost(row: ExpenseListItemDto): boolean {
    return canPostExpense(row.status) && this.hasApprovePermission();
  }

  protected canCancel(row: ExpenseListItemDto): boolean {
    return canCancelExpense(row.status) && this.hasDeletePermission();
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/treasury/expenses/new');
  }

  protected openDetails(row: ExpenseListItemDto): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailsPublicId.set(row.publicId);
  }

  protected closeDetails(): void {
    this.detailsPublicId.set(null);
  }

  protected openEdit(row: ExpenseListItemDto): void {
    if (!this.canEdit(row)) {
      return;
    }
    void this.router.navigate(['/app/treasury/expenses', row.publicId, 'edit']);
  }

  protected openPost(row: ExpenseListItemDto): void {
    if (!this.canPost(row)) {
      return;
    }
    void this.router.navigate(['/app/treasury/expenses', row.publicId, 'post']);
  }

  protected confirmCancel(row: ExpenseListItemDto): void {
    if (!this.canCancel(row)) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('expenseManagement.confirmCancel'))) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .cancel(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onStatusChange(value: string): void {
    const v = value as ExpenseStatusFilter;
    this.statusFilter.set(
      v === 'draft' || v === 'posted' || v === 'cancelled' ? v : 'all',
    );
    this.pageIndex.set(0);
    this.refreshData();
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
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.branchFilter.set('');
    this.statusFilter.set('all');
    this.draftFromDate.set('');
    this.draftToDate.set('');
    this.appliedFromDate.set('');
    this.appliedToDate.set('');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected statCountDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v).padStart(2, '0');
  }

  protected statAmountDisplay(): string {
    if (this.statsLoading()) {
      return '—';
    }
    const v = this.statPostedAmount();
    return v === null ? '—' : this.money(v);
  }

  protected branchOptionLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
  }

  private ensureUserThenLoad(): void {
    this.branchLookup.getLookup().subscribe({
      next: (list) => this.branches.set(list),
      error: () => this.branches.set([]),
    });
    const load = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: load,
      error: load,
    });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.requestStats();
    this.requestListLoad();
  }

  private requestListLoad(): void {
    this.listRequest.next();
  }

  private requestStats(): void {
    this.statsRequest.next();
  }

  private buildStatsListQuery(status: DocumentStatusValue) {
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      pageNumber: 1,
      pageSize: 1,
      branchPublicId: this.branchFilter() || null,
      status,
      fromUtc,
      toUtc,
    };
  }
}
