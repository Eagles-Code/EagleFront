import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { TransactionListItemDto } from '../../../core/models/transaction.model';
import {
  TRANSACTION_PERMISSIONS,
  authHasTransactionPermission,
} from '../../../core/treasury/transactions-permissions';
import { TransactionsService } from '../../../core/treasury/transactions.service';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { formatMoney } from '../../partners/partner.util';
import type { TransactionTypeFilter } from '../../../core/models/transaction.model';
import {
  TRANSACTION_STATUS_FILTERS,
  TRANSACTION_TYPE_FILTERS,
  canCancelTransaction,
  canEditTransaction,
  canPostTransaction,
  displayTransactionStatusBadgeClass,
  displayTransactionStatusLabelKey,
  formatTransactionDate,
  listQueryFromTransactionStatusFilter,
  paymentMethodLabelKey,
  resolveTransactionError,
  transactionTypeFilterKey,
  transactionTypeIcon,
  transactionTypeIconClass,
  transactionTypeLabelKey,
  transactionTypesForFilter,
  transactionStatusFilterKey,
  type TransactionStatusFilter,
} from '../transaction.util';

@Component({
  selector: 'app-transaction-management',
  imports: [
    FormsModule,
    TranslatePipe, RouterLink,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './transaction-management.component.html',
  styleUrl: './transaction-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly statusFilters = TRANSACTION_STATUS_FILTERS;
  protected readonly typeFilters = TRANSACTION_TYPE_FILTERS;
  protected readonly transactionStatusFilterKey = transactionStatusFilterKey;
  protected readonly transactionTypeFilterKey = transactionTypeFilterKey;
  protected readonly displayTransactionStatusBadgeClass = displayTransactionStatusBadgeClass;
  protected readonly displayTransactionStatusLabelKey = displayTransactionStatusLabelKey;
  protected readonly formatTransactionDate = formatTransactionDate;
  protected readonly transactionTypeLabelKey = transactionTypeLabelKey;
  protected readonly paymentMethodLabelKey = paymentMethodLabelKey;
  protected readonly transactionTypeIcon = transactionTypeIcon;
  protected readonly transactionTypeIconClass = transactionTypeIconClass;
  protected readonly canEditTransaction = canEditTransaction;
  protected readonly canPostTransaction = canPostTransaction;
  protected readonly canCancelTransaction = canCancelTransaction;

  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(TransactionsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private readonly liquidityRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly branchFilter = signal('');
  protected readonly statusFilter = signal<TransactionStatusFilter>('all');
  protected readonly typeFilter = signal<TransactionTypeFilter>('all');
  protected readonly searchFilter = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly liquidityLoading = signal(false);
  protected readonly rows = signal<TransactionListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly liquidityTotal = signal<number | null>(null);

  protected readonly filteredRows = computed(() => {
    const types = transactionTypesForFilter(this.typeFilter());
    const rows = this.rows();
    if (!types) {
      return rows;
    }
    return rows.filter((r) => types.includes(r.transactionType));
  });

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.filteredRows();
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
        toastPermissionWarning(this.toast, this.i18n.translate('transactionManagement.noPermission'), 'transaction-management-perm-0');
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
              status: listQueryFromTransactionStatusFilter(this.statusFilter()),
              search: this.searchFilter() || null,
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
          this.error.set(resolveTransactionError(err, this.i18n));
        },
      });

    this.liquidityRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.liquidityLoading.set(true);
          return this.api.getCashInstruments(this.branchFilter() || null).pipe(
            catchError(() => of([])),
            finalize(() => this.liquidityLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (items) => {
          const total = items.reduce((sum, row) => sum + row.currentBalance, 0);
          this.liquidityTotal.set(total);
        },
        error: () => this.liquidityTotal.set(null),
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.create);
  }

  protected hasEditPermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.edit);
  }

  protected hasApprovePermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.approve);
  }

  protected hasDeletePermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.delete);
  }

  protected money(value: number, code?: string): string {
    const m = formatMoney(value, this.i18n.lang());
    return code ? `${m} ${code}` : m;
  }

  protected liquidityDisplay(): string {
    const v = this.liquidityTotal();
    if (v === null) {
      return '—';
    }
    return this.money(v);
  }

  protected branchOptionLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
  }

  protected openCreate(): void {
    void this.router.navigate(['/app/treasury/transactions/new']);
  }

  protected openEdit(row: TransactionListItemDto): void {
    void this.router.navigate(['/app/treasury/transactions', row.publicId, 'edit']);
  }

  protected openPost(row: TransactionListItemDto): void {
    void this.router.navigate(['/app/treasury/transactions', row.publicId, 'post']);
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.refresh();
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set((value || 'all') as TransactionStatusFilter);
    this.pageIndex.set(0);
    this.refresh();
  }

  protected onTypeChange(value: string): void {
    this.typeFilter.set((value || 'all') as TransactionTypeFilter);
    this.pageIndex.set(0);
    this.refresh();
  }

  protected onSearchInput(value: string): void {
    this.searchFilter.set(value);
    this.pageIndex.set(0);
    this.refresh();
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
    this.refresh();
  }

  protected refresh(): void {
    this.listRequest.next();
    this.liquidityRequest.next();
  }

  protected goToPage(page: number): void {
    const idx = page - 1;
    if (idx < 0 || idx >= this.totalPages()) {
      return;
    }
    this.pageIndex.set(idx);
    this.listRequest.next();
  }

  protected cancelRow(row: TransactionListItemDto): void {
    if (!canCancelTransaction(row.status) || !this.hasDeletePermission()) {
      return;
    }
    if (!confirm(this.i18n.translate('transactionManagement.confirmCancel'))) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .cancel(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refresh(),
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }

  private ensureUserThenLoad(): void {
    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.branches.set(list);
        this.refresh();
      });
  }
}
