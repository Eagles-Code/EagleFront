import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AppButtonComponent, AppConfirmDialogComponent, AppIconButtonComponent, AppListPageComponent, AppStatisticCardComponent } from '../../../shared/components';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { DocumentStatus } from '../../../core/models/expense.model';
import type { ExpenseListItemDto } from '../../../core/models/expense.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  EXPENSE_PERMISSIONS,
  authHasExpensePermission,
} from '../../../core/treasury/expenses-permissions';
import { ExpensesService } from '../../../core/treasury/expenses.service';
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
  imports: [TranslatePipe, ExpenseDetailsModalComponent, AppListPageComponent, AppButtonComponent, AppIconButtonComponent, AppStatisticCardComponent, AppConfirmDialogComponent],
  templateUrl: './expense-management.component.html',
  styleUrl: './expense-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseManagementComponent {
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
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<ExpenseListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly confirmVisible = signal(false);
  protected readonly pendingConfirm = signal<ExpenseListItemDto | null>(null);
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

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    return n <= 0 ? [] : Array.from({ length: n }, (_, i) => i + 1);
  });

  constructor() {
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.error.set(null);
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: this.branchFilter() || null,
              status: listQueryFromExpenseStatusFilter(this.statusFilter()),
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
          return forkJoin({
            draft: this.api.listPaged({ pageNumber: 1, pageSize: 1, status: DocumentStatus.Draft }),
            posted: this.api.listPaged({ pageNumber: 1, pageSize: 1, status: DocumentStatus.Posted }),
            sample: this.api.listPaged({ pageNumber: 1, pageSize: 100, status: DocumentStatus.Posted }),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ draft, posted, sample }) => {
          this.statDraftCount.set(draft.totalCount);
          this.statPostedCount.set(posted.totalCount);
          this.statPostedAmount.set(
            (sample.items ?? []).reduce((sum, row) => sum + row.amount, 0),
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
    if (!(this.canCancel(row))) {
      return;
    }
    this.pendingConfirm.set(row);
    this.confirmVisible.set(true);
  }

  protected executeCancel(): void {
    const row = this.pendingConfirm();
    if (!row || !(this.canCancel(row))) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api.cancel(row.publicId)
      .pipe(
        finalize(() => {
          this.rowBusyPublicId.set(null);
          this.confirmVisible.set(false);
          this.pendingConfirm.set(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
  }
  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected onStatusChange(value: string): void {
    const v = value as ExpenseStatusFilter;
    this.statusFilter.set(
      v === 'draft' || v === 'posted' || v === 'cancelled' ? v : 'all',
    );
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected refresh(): void {
    this.branchFilter.set('');
    this.statusFilter.set('all');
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
}
