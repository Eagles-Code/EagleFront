import { Injectable, inject, signal } from '@angular/core';
import { catchError, forkJoin, map, of, switchMap, type Observable } from 'rxjs';
import { AccountsService } from '../../core/accounting/accounts.service';
import { AuthService } from '../../core/auth/auth.service';
import { CurrencyLookupService } from '../../core/currencies/currency-lookup.service';
import { CurrenciesService } from '../../core/currencies/currencies.service';
import type { AccountChartRowDto, AccountLookupDto } from '../../core/models/account.model';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';
import type { OrganizationDetailDto } from '../../core/models/organization.model';
import { OrganizationService } from '../../core/organizations/organization.service';
import {
  mergeOrganizationCurrencyLookup,
  normalizeGuidString,
} from '../../core/organizations/organization-dto-normalize';
import { buildCurrencyLookupMap } from '../accounts/account-currency.util';
import {
  buildChartByPublicId,
  currencyDisplayLabel,
  formatReportMoney,
  resolveAccountCurrencyCode,
  resolveDefaultCurrencyLookupItem,
  userDefaultCurrencyCode,
} from './report-currency.util';

@Injectable({ providedIn: 'root' })
export class ReportCurrencyService {
  private readonly auth = inject(AuthService);
  private readonly orgApi = inject(OrganizationService);
  private readonly currencyApi = inject(CurrencyLookupService);
  private readonly currenciesApi = inject(CurrenciesService);
  private readonly accountsApi = inject(AccountsService);

  private readonly lookupMap = signal<ReadonlyMap<string, CodeLookupItem>>(new Map());
  private readonly chartById = signal<ReadonlyMap<string, AccountChartRowDto>>(new Map());
  private readonly orgCurrencyCode = signal<string | null>(null);
  private readonly orgCurrencyPublicId = signal<string | null>(null);
  private contextLoaded = false;

  /** Organization default currency id (accounting settings), when loaded. */
  defaultCurrencyPublicId(): string | null {
    return this.orgCurrencyPublicId();
  }

  /** Organization registered default, then system default code. */
  defaultCurrencyCode(): string | null {
    return this.orgCurrencyCode() || userDefaultCurrencyCode(this.auth.user());
  }

  resolveDefaultCurrency(currencies: readonly CodeLookupItem[]): CodeLookupItem | null {
    return resolveDefaultCurrencyLookupItem(currencies, {
      preferredPublicId: this.orgCurrencyPublicId(),
      orgCurrencyCode: this.orgCurrencyCode(),
      userCurrencyCode: userDefaultCurrencyCode(this.auth.user()),
    });
  }

  syncOrganizationDefault(org: OrganizationDetailDto | null | undefined): void {
    const code = org?.defaultCurrencyCode?.trim();
    if (code) {
      this.orgCurrencyCode.set(code);
    }
    const publicId = org?.defaultCurrencyPublicId?.trim();
    if (publicId) {
      this.orgCurrencyPublicId.set(normalizeGuidString(publicId) || publicId);
    }
  }

  defaultCurrencyLabel(lang: string): string {
    return currencyDisplayLabel(this.defaultCurrencyCode(), lang);
  }

  currencyLookupMap(): ReadonlyMap<string, CodeLookupItem> {
    return this.lookupMap();
  }

  chartAccountsMap(): ReadonlyMap<string, AccountChartRowDto> {
    return this.chartById();
  }

  formatAmount(value: number, lang: string, currencyCode?: string | null): string {
    const code = currencyCode?.trim() || this.defaultCurrencyCode();
    return formatReportMoney(value, lang, code);
  }

  currencyLabel(code: string | null | undefined, lang: string): string {
    return currencyDisplayLabel(code, lang);
  }

  currencyForChartAccount(accountPublicId: string): string | null {
    const account = this.chartById().get(accountPublicId);
    return resolveAccountCurrencyCode(account, this.lookupMap(), this.defaultCurrencyCode());
  }

  /** Currency for a posting account from lookup row (chart may be loaded separately). */
  currencyForLookupAccount(
    account: AccountLookupDto | undefined,
    accountPublicId: string,
  ): string | null {
    const fromChart = this.chartById().get(accountPublicId);
    if (fromChart) {
      return resolveAccountCurrencyCode(fromChart, this.lookupMap(), this.defaultCurrencyCode());
    }
    return this.defaultCurrencyCode();
  }

  /**
   * Loads currency lookup, organization default, and chart (for per-account currency).
   * Safe to call multiple times; loads once.
   */
  ensureContext(): Observable<void> {
    if (this.contextLoaded) {
      return of(undefined);
    }
    return this.orgApi.getLookup().pipe(
      switchMap((orgs) => {
        const first = orgs[0];
        const orgDetail$ = first
          ? this.orgApi
              .getDetail(normalizeGuidString(first.publicId) || first.publicId)
              .pipe(catchError(() => of(null)))
          : of(null);
        return forkJoin({
          currencies: this.currencyApi.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
          chart: this.accountsApi.getChart(true).pipe(catchError(() => of([] as AccountChartRowDto[]))),
          orgDetail: orgDetail$,
        });
      }),
      map(({ currencies, chart, orgDetail }) => {
        this.lookupMap.set(buildCurrencyLookupMap(currencies));
        this.chartById.set(buildChartByPublicId(chart));
        const code = orgDetail?.defaultCurrencyCode?.trim();
        if (code) {
          this.orgCurrencyCode.set(code);
        }
        const currencyPublicId = orgDetail?.defaultCurrencyPublicId?.trim();
        if (currencyPublicId) {
          this.orgCurrencyPublicId.set(normalizeGuidString(currencyPublicId) || currencyPublicId);
        }
        this.contextLoaded = true;
      }),
      map(() => undefined),
    );
  }

  /** Forces chart refresh (e.g. after trial balance load already has chart). */
  setChart(chart: AccountChartRowDto[]): void {
    this.chartById.set(buildChartByPublicId(chart));
  }

  setLookupItems(currencies: CodeLookupItem[]): void {
    this.lookupMap.set(buildCurrencyLookupMap(currencies));
  }

  /** Always loads organization detail (not cached by `ensureContext`). */
  loadOrganizationDetail(): Observable<OrganizationDetailDto | null> {
    return this.orgApi.getLookup().pipe(
      switchMap((orgs) => {
        const first = orgs[0];
        if (!first?.publicId?.trim()) {
          return of(null);
        }
        return this.orgApi.getDetail(first.publicId.trim()).pipe(catchError(() => of(null)));
      }),
      catchError(() => of(null)),
    );
  }

  /**
   * Merges organization default into currency lookup and resolves the document default.
   * Used by purchase/sales forms on create.
   */
  prepareDocumentCurrencyContext(currencies: readonly CodeLookupItem[]): Observable<{
    currencies: CodeLookupItem[];
    orgDetail: OrganizationDetailDto | null;
    defaultCurrency: CodeLookupItem | null;
  }> {
    return this.loadOrganizationDetail().pipe(
      switchMap((orgDetail) => {
        this.syncOrganizationDefault(orgDetail);
        const merged = orgDetail
          ? mergeOrganizationCurrencyLookup([...currencies], orgDetail)
          : [...currencies];
        const currencyId = normalizeGuidString(orgDetail?.defaultCurrencyPublicId ?? '');
        if (!currencyId) {
          return of({
            currencies: merged,
            orgDetail,
            defaultCurrency: resolveDefaultCurrencyLookupItem(merged, {
              preferredPublicId: null,
              orgCurrencyCode: orgDetail?.defaultCurrencyCode ?? this.orgCurrencyCode(),
              userCurrencyCode: userDefaultCurrencyCode(this.auth.user()),
            }),
          });
        }

        const existing = merged.find((c) => normalizeGuidString(c.publicId) === currencyId);
        if (existing) {
          return of({ currencies: merged, orgDetail, defaultCurrency: existing });
        }

        return this.currenciesApi.getByPublicId(currencyId).pipe(
          catchError(() => of(null)),
          map((detail) => {
            const list = detail
              ? [
                  {
                    publicId: currencyId,
                    code: detail.code,
                    nameAr: detail.nameAr,
                    nameEn: detail.nameEn,
                  },
                  ...merged,
                ]
              : merged;
            const defaultCurrency =
              list.find((c) => normalizeGuidString(c.publicId) === currencyId) ??
              resolveDefaultCurrencyLookupItem(list, {
                preferredPublicId: currencyId,
                orgCurrencyCode: orgDetail?.defaultCurrencyCode ?? detail?.code ?? null,
                userCurrencyCode: userDefaultCurrencyCode(this.auth.user()),
              });
            return { currencies: list, orgDetail, defaultCurrency };
          }),
        );
      }),
    );
  }
}
