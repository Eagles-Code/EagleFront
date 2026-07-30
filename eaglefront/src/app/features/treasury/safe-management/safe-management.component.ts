import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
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
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { SafeListItemDto } from '../../../core/models/safe.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { SafesService } from '../../../core/treasury/safes.service';
import { formatMoney } from '../../partners/partner.util';

@Component({
  selector: 'app-safe-management',
  imports: [TranslatePipe],
  templateUrl: './safe-management.component.html',
  styleUrl: './safe-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SafeManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly safesApi = inject(SafesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly branchFilter = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);  protected readonly rows = signal<SafeListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly statTotalBalance = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statMainCount = signal<number | null>(null);
  protected readonly statSubCount = signal<number | null>(null);
  protected readonly statCurrencyCodes = signal<string | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);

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

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('safeManagement.noPermission'), 'safe-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);          const branch = this.branchFilter().trim();
          return this.safesApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              branchPublicId: branch || null,
              includeInactive: this.includeInactive(),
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
          this.error.set(this.resolveListError(err));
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
            active: this.safesApi.listPaged({
              pageNumber: 1,
              pageSize: 1,
              includeInactive: false,
            }),
            sample: this.safesApi.listPaged({
              pageNumber: 1,
              pageSize: 100,
              includeInactive: true,
            }),
            currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ active, sample, currencies }) => {
          this.currencies.set(currencies);
          const items = sample.items ?? [];
          this.statActive.set(active.totalCount);
          this.statTotalBalance.set(items.reduce((sum, row) => sum + row.currentBalance, 0));
          this.statMainCount.set(items.filter((r) => r.isMain).length);
          this.statSubCount.set(items.filter((r) => !r.isMain).length);
          const codes = [
            ...new Set(
              items
                .map((r) => this.resolveCurrencyCode(r))
                .filter((c): c is string => Boolean(c)),
            ),
          ];
          this.statCurrencyCodes.set(codes.length ? codes.join(', ') : null);
        },
        error: () => {
          this.statActive.set(null);
          this.statTotalBalance.set(null);
          this.statMainCount.set(null);
          this.statSubCount.set(null);
          this.statCurrencyCodes.set(null);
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
    return this.auth.hasPermission('Treasury.Safe.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Treasury.Safe.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Treasury.Safe.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Treasury.Safe.Delete');
  }

  protected rowActionsBlocked(row: SafeListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected safeName(row: SafeListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected safeNameSecondary(row: SafeListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected branchLabel(row: SafeListItemDto): string {
    const fromRow =
      this.i18n.lang() === 'en'
        ? row.branchNameEn?.trim() || row.branchNameAr?.trim()
        : row.branchNameAr?.trim() || row.branchNameEn?.trim();
    if (fromRow) {
      return fromRow;
    }
    const pid = normalizeGuidString(row.branchPublicId);
    const b = this.branches().find((x) => normalizeGuidString(x.publicId) === pid);
    if (!b) {
      return row.branchPublicId || '—';
    }
    const name = this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
    return b.code ? `${name} (${b.code})` : name;
  }

  protected currencyLabel(row: SafeListItemDto): string {
    const code = this.resolveCurrencyCode(row);
    if (code) {
      return code;
    }
    const name =
      this.i18n.lang() === 'en'
        ? row.currencyNameEn?.trim() || row.currencyNameAr?.trim()
        : row.currencyNameAr?.trim() || row.currencyNameEn?.trim();
    if (name) {
      return name;
    }
    const pid = normalizeGuidString(row.currencyPublicId);
    const c = this.currencies().find((x) => normalizeGuidString(x.publicId) === pid);
    if (c) {
      return c.code || (this.i18n.lang() === 'en' ? c.nameEn : c.nameAr);
    }
    return '—';
  }

  private resolveCurrencyCode(row: SafeListItemDto): string | null {
    const fromRow = row.currencyCode?.trim();
    if (fromRow) {
      return fromRow;
    }
    const pid = normalizeGuidString(row.currencyPublicId);
    const c = this.currencies().find((x) => normalizeGuidString(x.publicId) === pid);
    return c?.code?.trim() || null;
  }

  protected money(value: number): string {
    return formatMoney(value, this.i18n.lang());
  }

  protected safeInitial(row: SafeListItemDto): string {
    const name = this.safeName(row).trim();
    return name.length ? name.charAt(0) : '?';
  }

  protected activeSafesHint(): string {
    if (this.statsLoading()) {
      return '—';
    }
    const main = this.statMainCount();
    const sub = this.statSubCount();
    if (main === null || sub === null) {
      return '—';
    }
    return this.i18n.translate('safeManagement.statActiveHint', { main, sub });
  }

  protected openEdit(row: SafeListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/treasury/safes', row.publicId, 'edit']);
  }

  protected addSafe(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/treasury/safes/new');
  }

  protected confirmDelete(row: SafeListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('safeManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.safesApi
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveListError(err)),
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
      this.requestListLoad();
    }, 350);
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.branchFilter.set('');
    this.includeInactive.set(true);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected statBalanceDisplay(): string {
    if (this.statsLoading()) {
      return '—';
    }
    const v = this.statTotalBalance();
    if (v === null) {
      return '—';
    }
    return this.money(v);
  }

  protected statCountDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  protected statCurrenciesDisplay(): string {
    if (this.statsLoading()) {
      return '—';
    }
    return this.statCurrencyCodes() ?? this.i18n.translate('safeManagement.statCurrenciesNone');
  }

  private ensureUserThenLoad(): void {
    this.branchLookup.getLookup().subscribe({
      next: (list) => this.branches.set(list),
      error: () => this.branches.set([]),
    });
    this.currencyLookup.getLookup().subscribe({
      next: (list) => this.currencies.set(list),
      error: () => this.currencies.set([]),
    });
    const loadSafes = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      loadSafes();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: loadSafes,
      error: loadSafes,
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

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('safeManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
