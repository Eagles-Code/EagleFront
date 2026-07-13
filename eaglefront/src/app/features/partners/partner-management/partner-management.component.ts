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
import {
  AppButtonComponent,
  AppDeleteDialogComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppStatisticCardComponent,
  AppStatusBadgeComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../shared/components';
import { appTableLazyToPageQuery } from '../../../shared/utils/app-table-lazy.util';

@Component({
  selector: 'app-partner-management',
  imports: [
    TranslatePipe,
    AppListPageComponent,
    AppStatisticCardComponent,
    AppButtonComponent,
    AppIconButtonComponent,
    AppStatusBadgeComponent,
    AppDeleteDialogComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
  ],
  templateUrl: './partner-management.component.html',
  styleUrl: './partner-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly partnersApi = inject(PartnersService);
  private readonly partnerReportsApi = inject(PartnerReportsService);
  private readonly tokenStore = inject(TokenStore);
  private readonly countriesApi = inject(CountriesLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private readonly statsRequest = new Subject<void>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly includeInactive = signal(false);
  protected readonly partnerTypeFilter = signal<string>('all');

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<PartnerListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<PartnerListItemDto | null>(null);
  protected readonly countries = signal<CodeLookupItem[]>([]);

  protected readonly statTotal = signal<number | null>(null);

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'code',
      header: this.i18n.translate('partnerManagement.colCode'),
      minWidth: '8rem',
    },
    {
      field: 'name',
      header: this.i18n.translate('partnerManagement.colName'),
      minWidth: '14rem',
    },
    {
      field: 'partnerType',
      header: this.i18n.translate('partnerManagement.colType'),
      minWidth: '9rem',
    },
    {
      field: 'countryPublicId',
      header: this.i18n.translate('partnerManagement.colCountry'),
      minWidth: '10rem',
    },
    {
      field: 'balance',
      header: this.i18n.translate('partnerManagement.colBalance'),
      minWidth: '10rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('partnerManagement.colStatus'),
      minWidth: '9rem',
    },
  ]);

  constructor() {
    this.countriesApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.countries.set(items),
        error: () => this.countries.set([]),
      });

    this.listRequest
      .pipe(
        switchMap((event) => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.error.set(null);
          this.lastLazy = event;
          const page = appTableLazyToPageQuery(event);
          const typeFilter = this.partnerTypeFilter();
          return this.partnersApi
            .listPaged({
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
              search: page.search || null,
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
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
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

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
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

  protected askDelete(row: PartnerListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    this.pendingDelete.set(row);
    this.deleteVisible.set(true);
  }

  protected executeDelete(): void {
    const row = this.pendingDelete();
    if (!row || !this.hasDeletePermission()) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.partnersApi
      .delete(row.publicId)
      .pipe(
        finalize(() => {
          this.rowBusyPublicId.set(null);
          this.deleteVisible.set(false);
          this.pendingDelete.set(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveListError(err)),
      });
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
    this.requestStats();
  }

  protected onPartnerTypeChange(value: string): void {
    this.partnerTypeFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
    this.requestStats();
  }

  protected refresh(): void {
    this.includeInactive.set(false);
    this.partnerTypeFilter.set('all');
    this.listRequest.next({
      ...this.lastLazy,
      first: 0,
      globalFilter: '',
      filters: {},
    });
    this.requestStats();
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
    this.listRequest.next(this.lastLazy);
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
