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
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { ElectronicWalletListItemDto } from '../../../core/models/electronic-wallet.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  ELECTRONIC_WALLET_PERMISSIONS,
  authHasElectronicWalletPermission,
} from '../../../core/treasury/electronic-wallets-permissions';
import { ElectronicWalletsService } from '../../../core/treasury/electronic-wallets.service';
import { formatMoney } from '../../partners/partner.util';
import { ElectronicWalletFormModalComponent } from '../electronic-wallet-form-modal/electronic-wallet-form-modal.component';
import { resolveElectronicWalletListError } from '../electronic-wallet.util';

export type WalletStatusFilter = 'all' | 'active' | 'inactive';

@Component({
  selector: 'app-electronic-wallet-management',
  imports: [TranslatePipe, ElectronicWalletFormModalComponent],
  templateUrl: './electronic-wallet-management.component.html',
  styleUrl: './electronic-wallet-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ElectronicWalletManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly banksApi = inject(ElectronicWalletsService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly currencyFilter = signal('');
  protected readonly statusFilter = signal<WalletStatusFilter>('all');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<ElectronicWalletListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly statTotalBalance = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statTotalRegistered = signal<number | null>(null);
  protected readonly statCurrencyCodes = signal<string | null>(null);

  protected readonly currencies = signal<CodeLookupItem[]>([]);

  protected readonly formOpen = signal(false);
  protected readonly editPublicId = signal<string | null>(null);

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

  protected readonly currencyPills = computed(() => {
    const raw = this.statCurrencyCodes();
    if (!raw) {
      return [];
    }
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('electronicWalletManagement.noPermission'), 'electronic-wallet-management-perm-0');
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
          return this.banksApi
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
          }
          const currency = this.currencyFilter().trim();
          if (currency) {
            items = items.filter(
              (r) => normalizeGuidString(r.currencyPublicId) === normalizeGuidString(currency),
            );
          }
          this.rows.set(items);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveWalletListError(err));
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
            active: this.banksApi.listPaged(this.buildStatsListQuery({ includeInactive: false })),
            sample: this.banksApi.listPaged({ ...this.buildStatsListQuery(), pageSize: 100 }),
            total: this.banksApi.listPaged(this.buildStatsListQuery()),
            currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ active, sample, total, currencies }) => {
          this.currencies.set(currencies);
          const items = this.applyClientStatFilters(sample.items ?? []);
          this.statActive.set(this.statusFilter() === 'inactive' ? 0 : active.totalCount);
          this.statTotalRegistered.set(total.totalCount);
          this.statTotalBalance.set(items.reduce((sum, row) => sum + row.currentBalance, 0));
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
          this.statTotalRegistered.set(null);
          this.statTotalBalance.set(null);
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
    return authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.edit);
  }

  protected hasCreatePermission(): boolean {
    return authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.create);
  }

  protected hasDeletePermission(): boolean {
    return authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.delete);
  }

  protected rowActionsBlocked(row: ElectronicWalletListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected walletName(row: ElectronicWalletListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected walletNameSecondary(row: ElectronicWalletListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected currencyLabel(row: ElectronicWalletListItemDto): string {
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
    return '—';
  }

  private resolveCurrencyCode(row: ElectronicWalletListItemDto): string | null {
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

  protected balanceWithCurrency(row: ElectronicWalletListItemDto): string {
    const code = this.resolveCurrencyCode(row) ?? '';
    return `${this.money(row.currentBalance)}${code ? ` ${code}` : ''}`;
  }

  protected walletInitial(row: ElectronicWalletListItemDto): string {
    const name = this.walletName(row).trim();
    return name.length ? name.charAt(0) : '?';
  }

  protected activeAccountsHint(): string {
    if (this.statsLoading()) {
      return '—';
    }
    const active = this.statActive();
    const total = this.statTotalRegistered();
    if (active === null || total === null) {
      return '—';
    }
    return this.i18n.translate('electronicWalletManagement.statActiveHint', { active, total });
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    this.editPublicId.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(row: ElectronicWalletListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    this.editPublicId.set(row.publicId);
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
    this.editPublicId.set(null);
  }

  protected onFormSaved(): void {
    this.closeForm();
    this.refreshData();
  }

  protected confirmDelete(row: ElectronicWalletListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('electronicWalletManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.banksApi
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveWalletListError(err)),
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

  protected onCurrencyChange(value: string): void {
    this.currencyFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onStatusChange(value: string): void {
    const v = value as WalletStatusFilter;
    this.statusFilter.set(v === 'active' || v === 'inactive' ? v : 'all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.currencyFilter.set('');
    this.statusFilter.set('all');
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
    return String(v).padStart(2, '0');
  }

  protected statCurrenciesDisplay(): string {
    if (this.statsLoading()) {
      return '—';
    }
    return this.statCurrencyCodes() ?? this.i18n.translate('electronicWalletManagement.statCurrenciesNone');
  }

  private ensureUserThenLoad(): void {
    this.currencyLookup.getLookup().subscribe({
      next: (list) => this.currencies.set(list),
      error: () => this.currencies.set([]),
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

  private buildStatsListQuery(overrides: { includeInactive?: boolean; pageSize?: number } = {}) {
    return {
      pageNumber: 1,
      pageSize: overrides.pageSize ?? 1,
      search: this.searchQuery() || null,
      includeInactive: overrides.includeInactive ?? this.listIncludeInactive(),
    };
  }

  private applyClientStatFilters(items: ElectronicWalletListItemDto[]): ElectronicWalletListItemDto[] {
    let list = items;
    if (this.statusFilter() === 'inactive') {
      list = list.filter((r) => !r.isActive);
    }
    const currency = this.currencyFilter().trim();
    if (currency) {
      list = list.filter(
        (r) => normalizeGuidString(r.currencyPublicId) === normalizeGuidString(currency),
      );
    }
    return list;
  }

  private resolveWalletListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('electronicWalletManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}

