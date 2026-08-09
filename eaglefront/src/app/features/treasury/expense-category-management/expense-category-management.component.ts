import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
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
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountLookupDto } from '../../../core/models/account.model';
import type { ExpenseCategoryListItemDto } from '../../../core/models/expense-category.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  EXPENSE_CATEGORY_PERMISSIONS,
  authHasExpenseCategoryPermission,
} from '../../../core/treasury/expense-categories-permissions';
import { ExpenseCategoriesService } from '../../../core/treasury/expense-categories.service';
import { accountLookupLabel } from '../../accounts/account-tree.util';
import { resolveExpenseCategoryListError } from '../expense-category.util';

export type ExpenseCategoryStatusFilter = 'all' | 'active' | 'inactive';

@Component({
  selector: 'app-expense-category-management',
  imports: [TranslatePipe],
  templateUrl: './expense-category-management.component.html',
  styleUrl: './expense-category-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseCategoryManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ExpenseCategoriesService);
  private readonly accountsApi = inject(AccountsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Resolve linked account labels when the list API returns only publicId. */
  private readonly accountsById = signal<Map<string, AccountLookupDto>>(new Map());

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<ExpenseCategoryStatusFilter>('all');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<ExpenseCategoryListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly lastRefreshedAt = signal<Date | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statInactive = signal<number | null>(null);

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
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

  protected readonly lastUpdateLabel = computed(() => {
    const at = this.lastRefreshedAt();
    if (!at) {
      return '—';
    }
    const diffMs = Date.now() - at.getTime();
    const minutes = Math.floor(diffMs / 60_000);
    if (minutes < 1) {
      return this.i18n.translate('expenseCategoryManagement.lastUpdateJustNow');
    }
    if (minutes < 60) {
      return this.i18n.translate('expenseCategoryManagement.lastUpdateMinutes', { count: minutes });
    }
    const hours = Math.floor(minutes / 60);
    return this.i18n.translate('expenseCategoryManagement.lastUpdateHours', { count: hours });
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('expenseCategoryManagement.noPermission'), 'expense-category-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const status = this.statusFilter();
          const includeInactive = status !== 'active';
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          let items = pr.items ?? [];
          const status = this.statusFilter();
          if (status === 'inactive') {
            items = items.filter((r) => !r.isActive);
          } else if (status === 'active') {
            items = items.filter((r) => r.isActive);
          }
          this.rows.set(items);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
          this.lastRefreshedAt.set(new Date());
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveExpenseCategoryListError(err, this.i18n));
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
            all: this.api.listPaged(this.buildStatsListQuery()),
            active: this.api.listPaged(this.buildStatsListQuery({ includeInactive: false })),
          }).pipe(
            catchError(() => EMPTY),
            finalize(() => this.statsLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ all, active }) => {
          const total = all.totalCount ?? 0;
          const activeCount = active.totalCount ?? 0;
          this.statTotal.set(total);
          this.statActive.set(activeCount);
          this.statInactive.set(Math.max(0, total - activeCount));
        },
        error: () => {
          this.statTotal.set(null);
          this.statActive.set(null);
          this.statInactive.set(null);
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasExpenseCategoryPermission(this.auth, EXPENSE_CATEGORY_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return authHasExpenseCategoryPermission(this.auth, EXPENSE_CATEGORY_PERMISSIONS.edit);
  }

  protected hasCreatePermission(): boolean {
    return authHasExpenseCategoryPermission(this.auth, EXPENSE_CATEGORY_PERMISSIONS.create);
  }

  protected hasDeletePermission(): boolean {
    return authHasExpenseCategoryPermission(this.auth, EXPENSE_CATEGORY_PERMISSIONS.delete);
  }

  protected rowActionsBlocked(row: ExpenseCategoryListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected categoryName(row: ExpenseCategoryListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected categoryNameSecondary(row: ExpenseCategoryListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected ledgerAccountLabel(row: ExpenseCategoryListItemDto): string {
    const code = row.defaultExpenseAccountCode?.trim();
    const name =
      this.i18n.lang() === 'en'
        ? row.defaultExpenseAccountNameEn?.trim() || row.defaultExpenseAccountNameAr?.trim()
        : row.defaultExpenseAccountNameAr?.trim() || row.defaultExpenseAccountNameEn?.trim();
    if (code && name) {
      return `${code} — ${name}`;
    }
    if (code) {
      return code;
    }
    if (name) {
      return name;
    }
    const pid = row.defaultExpenseAccountPublicId?.trim();
    if (pid) {
      const key = normalizeGuidString(pid) || pid;
      const fromLookup = this.accountsById().get(key);
      if (fromLookup) {
        return accountLookupLabel(fromLookup, this.i18n.lang());
      }
    }
    return '—';
  }

  protected categoryInitial(row: ExpenseCategoryListItemDto): string {
    const name = this.categoryName(row).trim();
    return name.length ? name.charAt(0) : '?';
  }

  protected statCountDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/treasury/expense-categories/new');
  }

  protected openEdit(row: ExpenseCategoryListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/treasury/expense-categories', row.publicId, 'edit']);
  }

  protected confirmDelete(row: ExpenseCategoryListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('expenseCategoryManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveExpenseCategoryListError(err, this.i18n)),
      });
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(this.searchInput());
      this.pageIndex.set(0);
      this.refreshData();
    }, 350);
  }

  protected onStatusChange(value: string): void {
    const v = value as ExpenseCategoryStatusFilter;
    this.statusFilter.set(v === 'active' || v === 'inactive' ? v : 'all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.statusFilter.set('all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected showActionSoon(): void {
    globalThis.alert?.(this.i18n.translate('expenseCategoryManagement.actionSoon'));
  }

  private ensureUserThenLoad(): void {
    this.accountsApi
      .lookup(false, true)
      .pipe(catchError(() => of([] as AccountLookupDto[])))
      .subscribe((accounts) => this.accountsById.set(this.buildAccountMap(accounts)));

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

  private buildAccountMap(accounts: AccountLookupDto[]): Map<string, AccountLookupDto> {
    const map = new Map<string, AccountLookupDto>();
    for (const a of accounts) {
      const key = normalizeGuidString(a.publicId) || a.publicId;
      map.set(key, a);
    }
    return map;
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.requestStats();
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private requestStats(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.statsRequest.next();
  }

  private listIncludeInactive(): boolean {
    return this.statusFilter() !== 'active';
  }

  private buildStatsListQuery(overrides: { includeInactive?: boolean } = {}) {
    return {
      pageNumber: 1,
      pageSize: 1,
      search: this.searchQuery() || null,
      includeInactive: overrides.includeInactive ?? this.listIncludeInactive(),
    };
  }
}
