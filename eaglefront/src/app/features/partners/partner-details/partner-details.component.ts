import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { I18nService } from '../../../core/i18n/i18n.service';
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
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { mapDocumentDetailToDocument } from '../../../core/print-export/mappers/document-detail.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { TokenStore } from '../../../core/auth/token-store.service';
import { CountriesLookupService } from '../../../core/countries/countries-lookup.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type {
  PartnerAddressDetailDto,
  PartnerContactDetailDto,
  PartnerDetailDto,
  PartnerPriceListDetailDto,
} from '../../../core/models/partner.model';
import { PartnerAddressesService } from '../../../core/partners/partner-addresses.service';
import { PartnerContactsService } from '../../../core/partners/partner-contacts.service';
import { PartnerPriceListsService } from '../../../core/partners/partner-price-lists.service';
import { PARTNER_LEDGER_PERMISSIONS, authHasPartnerLedgerPermission } from '../../../core/accounting/partner-ledger-permissions';
import { PARTNERS_PARTNER_PERMISSIONS } from '../../../core/partners/partners-permissions';
import { PartnersService } from '../../../core/partners/partners.service';
import { PriceListsService } from '../../../core/price-lists/price-lists.service';
import type { PriceListLookupItem } from '../../../core/models/price-list.model';
import {
  bilingualLabel,
  formatMoney,
  lookupLabel,
  partnerDisplayName,
  partnerOpeningBalanceLabel,
  partnerTypeLabel,
} from '../partner.util';

type DetailsTabId = 'overview' | 'contacts' | 'addresses' | 'price-lists';

@Component({
  selector: 'app-partner-details',
  imports: [TranslatePipe, PrintExportToolbarComponent],
  templateUrl: './partner-details.component.html',
  styleUrl: './partner-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerDetailsComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly partnersApi = inject(PartnersService);
  private readonly contactsApi = inject(PartnerContactsService);
  private readonly addressesApi = inject(PartnerAddressesService);
  private readonly partnerPriceListsApi = inject(PartnerPriceListsService);
  private readonly countriesApi = inject(CountriesLookupService);
  private readonly currenciesApi = inject(CurrencyLookupService);
  private readonly priceListsApi = inject(PriceListsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tokenStore = inject(TokenStore);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'partners.partner';

  protected override get reportFileName(): string {
    const d = this.detail();
    return d ? `partner-${d.code}` : 'partner';
  }

  protected readonly loading = signal(true);  protected readonly detail = signal<PartnerDetailDto | null>(null);
  protected readonly contacts = signal<PartnerContactDetailDto[]>([]);
  protected readonly addresses = signal<PartnerAddressDetailDto[]>([]);
  protected readonly priceLists = signal<PartnerPriceListDetailDto[]>([]);
  protected readonly countries = signal<CodeLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly catalogPriceLists = signal<PriceListLookupItem[]>([]);
  protected readonly activeTab = signal<DetailsTabId>('overview');

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('partnerDetails.noPermission'), 'partner-details-perm-0');
      }
    });

    super();
    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.load(),
        error: () => this.load(),
      });
    });
  }

  protected hasViewPermission(): boolean {
    return (
      this.auth.hasPermission(PARTNERS_PARTNER_PERMISSIONS.view) ||
      this.auth.tokenHasPermission(PARTNERS_PARTNER_PERMISSIONS.view)
    );
  }

  protected hasEditPermission(): boolean {
    return (
      this.auth.hasPermission(PARTNERS_PARTNER_PERMISSIONS.edit) ||
      this.auth.tokenHasPermission(PARTNERS_PARTNER_PERMISSIONS.edit)
    );
  }

  protected displayName(): string {
    const d = this.detail();
    return d ? partnerDisplayName(d, this.lang()) : '';
  }

  protected typeLabel(): string {
    const d = this.detail();
    return d ? partnerTypeLabel(d.partnerType, this.i18n) : '—';
  }

  protected countryLabel(publicId: string | null): string {
    if (!publicId) {
      return '—';
    }
    const c = this.countries().find((x) => x.publicId === publicId);
    return c ? lookupLabel(c, this.lang()) : '—';
  }

  protected currencyLabel(publicId: string | null): string {
    if (!publicId) {
      return '—';
    }
    const c = this.currencies().find((x) => x.publicId === publicId);
    return c ? lookupLabel(c, this.lang()) : '—';
  }

  protected priceListLabel(publicId: string): string {
    const pl = this.catalogPriceLists().find((x) => x.publicId === publicId);
    return pl ? bilingualLabel(pl.nameAr, pl.nameEn, this.lang()) : publicId;
  }

  protected money(value: number): string {
    return formatMoney(value, this.lang());
  }

  protected balanceLabel(d: PartnerDetailDto): string {
    return partnerOpeningBalanceLabel(d, this.i18n, this.lang());
  }

  protected contactName(row: PartnerContactDetailDto): string {
    return bilingualLabel(row.nameAr, row.nameEn, this.lang());
  }

  protected setTab(tab: DetailsTabId): void {
    this.activeTab.set(tab);
  }

  protected edit(): void {
    const pid = this.detail()?.publicId;
    if (!pid || !this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/partners', pid, 'edit']);
  }

  protected print(): void {
    if (!this.detail()) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (!this.detail()) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (!this.detail()) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (!this.detail()) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const d = this.detail()!;
    return mapDocumentDetailToDocument({
      title: this.displayName(),
      subtitle: d.code,
      fields: [
        { label: this.i18n.translate('partnerDetails.labelStatus'), value: this.i18n.translate(d.isActive ? 'partnerManagement.statusActive' : 'partnerManagement.statusInactive') },
        { label: this.i18n.translate('partnerDetails.labelType'), value: this.typeLabel() },
        { label: this.i18n.translate('partnerDetails.labelCountry'), value: this.countryLabel(d.countryPublicId) },
        { label: this.i18n.translate('partnerDetails.labelCreditLimit'), value: this.money(d.creditLimit) },
        { label: this.i18n.translate('partnerDetails.labelOpeningBalance'), value: this.balanceLabel(d) },
        { label: this.i18n.translate('partnerDetails.labelLedgerAccount'), value: d.ledgerAccountCode || '—' },
        { label: this.i18n.translate('partnerDetails.labelCurrency'), value: this.currencyLabel(d.ledgerCurrencyPublicId) },
      ],
      locale: this.lang() as 'ar' | 'en',
    });
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/partners');
  }

  protected canViewStatement(): boolean {
    return Boolean(this.detail()?.ledgerAccountPublicId?.trim());
  }

  protected canViewPartnerLedger(): boolean {
    return authHasPartnerLedgerPermission(this.auth, PARTNER_LEDGER_PERMISSIONS.view);
  }

  protected viewStatement(): void {
    const ledgerId = this.detail()?.ledgerAccountPublicId?.trim();
    const branchId = this.tokenStore.getBranchPublicId() ?? '';
    if (!ledgerId || !branchId) {
      return;
    }
    void this.router.navigate(['/app/accounting-reports/account-statements', ledgerId], {
      queryParams: { branch: branchId },
    });
  }

  protected viewPartnerLedger(): void {
    const partnerId = this.detail()?.publicId?.trim();
    const branchId = this.tokenStore.getBranchPublicId() ?? '';
    if (!partnerId) {
      return;
    }
    void this.router.navigate(['/app/accounting-reports/partner-ledger'], {
      queryParams: { partnerPublicId: partnerId, branch: branchId || null },
    });
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    const pid = this.route.snapshot.paramMap.get('publicId');
    if (!pid) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('login.errors.generic'));
      return;
    }

    this.loading.set(true);    forkJoin({
      detail: this.partnersApi.getByPublicId(pid),
      contacts: this.contactsApi.list(pid),
      addresses: this.addressesApi.list(pid),
      priceLists: this.partnerPriceListsApi.list(pid),
      countries: this.countriesApi.getLookup(),
      currencies: this.currenciesApi.getLookup(),
      catalogPriceLists: this.priceListsApi.lookup({ includeInactive: true }),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.detail.set(result.detail);
          this.contacts.set(result.contacts);
          this.addresses.set(result.addresses);
          this.priceLists.set(result.priceLists);
          this.countries.set(result.countries);
          this.currencies.set(result.currencies);
          this.catalogPriceLists.set(result.catalogPriceLists);
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('partnerForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
