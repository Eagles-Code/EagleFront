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
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { CountriesLookupService } from '../../../core/countries/countries-lookup.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { PartnerListItemDto, PartnerTypeValue } from '../../../core/models/partner.model';
import { PARTNERS_PARTNER_PERMISSIONS } from '../../../core/partners/partners-permissions';
import { PartnersService } from '../../../core/partners/partners.service';
import { PartnerReportsService } from '../../../core/partners/partner-reports.service';
import {
  partnerDisplayName,
  partnerBalanceAmount,
  partnerOpeningBalanceLabel,
  partnerTypeLabel,
  lookupLabel,
  partnerInitial,
} from '../partner.util';

@Component({
  selector: 'app-partner-management',
  imports: [TranslatePipe],
  templateUrl: './partner-management.component.html',
  styleUrl: './partner-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly partnersApi = inject(PartnersService);
  private readonly partnerReportsApi = inject(PartnerReportsService);
  private readonly tokenStore = inject(TokenStore);
  private readonly countriesApi = inject(CountriesLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly includeInactive = signal(false);
  protected readonly partnerTypeFilter = signal<string>('all');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);  protected readonly rows = signal<PartnerListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly countries = signal<CodeLookupItem[]>([]);

  protected readonly statTotal = signal<number | null>(null);

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: this.rows() };
    }
    return {
      from: idx * ps + 1,
      to: Math.min(total, (idx + 1) * ps),
      idx,
      slice: this.rows(),
    };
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
        toastPermissionWarning(this.toast, this.i18n.translate('partnerManagement.noPermission'), 'partner-management-perm-0');
      }
    });

    this.countriesApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.countries.set(items),
        error: () => this.countries.set([]),
      });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);          const typeFilter = this.partnerTypeFilter();
          return this.partnersApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive: this.includeInactive(),
              partnerType:
                typeFilter === 'all' ? null : (Number(typeFilter) as PartnerTypeValue),
            })
            .pipe(
              switchMap((result) => {
                const items = result.items ?? [];
                if (items.length === 0) {
                  return of(result);
                }
                const branchId = this.tokenStore.getBranchPublicId()?.trim();
                const withReports$ = branchId
                  ? this.partnerReportsApi.getBalanceMap(branchId).pipe(
                      map((balanceMap) =>
                        items.map((row) => this.mergeReportBalance(row, balanceMap)),
                      ),
                      catchError(() => of(items)),
                    )
                  : of(items);
                return withReports$.pipe(
                  switchMap((merged) => this.enrichOpeningBalancesFromDetail(merged)),
                  map((enriched) => ({ ...result, items: enriched })),
                );
              }),
              finalize(() => this.loading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.totalCount.set(result.totalCount ?? 0);
          this.totalPages.set(result.totalPages ?? 0);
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
          return this.partnersApi
            .listPaged({ pageNumber: 1, pageSize: 1, includeInactive: true })
            .pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => this.statTotal.set(result.totalCount),
        error: () => this.statTotal.set(null),
      });

    afterNextRender(() => this.ensureUserThenLoad());

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return this.can(PARTNERS_PARTNER_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return this.can(PARTNERS_PARTNER_PERMISSIONS.edit);
  }

  protected hasCreatePermission(): boolean {
    return this.can(PARTNERS_PARTNER_PERMISSIONS.create);
  }

  protected hasDeletePermission(): boolean {
    return this.can(PARTNERS_PARTNER_PERMISSIONS.delete);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected rowActionsBlocked(row: PartnerListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected displayName(row: PartnerListItemDto): string {
    return partnerDisplayName(row, this.lang());
  }

  protected typeLabel(row: PartnerListItemDto): string {
    return partnerTypeLabel(row.partnerType, this.i18n);
  }

  protected countryLabel(countryPublicId: string | null): string {
    if (!countryPublicId) {
      return '—';
    }
    const c = this.countries().find((x) => x.publicId === countryPublicId);
    return c ? lookupLabel(c, this.lang()) : '—';
  }

  protected openingBalanceLabel(row: PartnerListItemDto): string {
    return partnerOpeningBalanceLabel(row, this.i18n, this.lang());
  }

  private mergeReportBalance(
    row: PartnerListItemDto,
    balanceMap: Map<string, number>,
  ): PartnerListItemDto {
    const reportBalance = balanceMap.get(row.publicId);
    if (reportBalance === undefined) {
      return row;
    }
    return {
      ...row,
      currentBalance: reportBalance,
    };
  }

  /** List API omits balances — load opening balance from partner detail when still zero. */
  private enrichOpeningBalancesFromDetail(items: PartnerListItemDto[]) {
    const needsDetail = items.filter((row) => partnerBalanceAmount(row) === 0);
    if (needsDetail.length === 0) {
      return of(items);
    }
    return forkJoin(
      needsDetail.map((row) =>
        this.partnersApi.getByPublicId(row.publicId).pipe(
          map((d) => ({ publicId: row.publicId, detail: d })),
          catchError(() => of({ publicId: row.publicId, detail: null })),
        ),
      ),
    ).pipe(
      map((details) => {
        const detailById = new Map(details.map((x) => [x.publicId, x.detail]));
        return items.map((row) => {
          if (partnerBalanceAmount(row) !== 0) {
            return row;
          }
          const d = detailById.get(row.publicId);
          if (!d) {
            return row;
          }
          return {
            ...row,
            openingBalance: d.openingBalance,
            openingBalanceType: d.openingBalanceType,
          };
        });
      }),
    );
  }

  protected initial(row: PartnerListItemDto): string {
    return partnerInitial(this.displayName(row));
  }

  protected openView(row: PartnerListItemDto): void {
    if (!this.hasViewPermission()) {
      return;
    }
    void this.router.navigate(['/app/partners', row.publicId]);
  }

  protected openEdit(row: PartnerListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/partners', row.publicId, 'edit']);
  }

  protected addPartner(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/partners/new');
  }

  protected confirmDelete(row: PartnerListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('partnerManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.partnersApi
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

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onPartnerTypeChange(value: string): void {
    this.partnerTypeFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.includeInactive.set(false);
    this.partnerTypeFilter.set('all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  private ensureUserThenLoad(): void {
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

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('partnerManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
