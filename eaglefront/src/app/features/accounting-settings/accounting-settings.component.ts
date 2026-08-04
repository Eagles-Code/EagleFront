import { toastPermissionWarning } from '../../core/ui/toast-feedback.util';
import { ToastService } from '../../core/ui/toast.service';
import { createToastErrorSignal } from '../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import { catchError, finalize, forkJoin, merge, of, switchMap, tap, throwError, type Observable } from 'rxjs';
import { AccountsService } from '../../core/accounting/accounts.service';
import { ACCOUNTING_SETTING_PERMISSIONS } from '../../core/accounting/report-permissions';
import { AccountingSettingsService } from '../../core/accounting/accounting-settings.service';
import { FiscalYearsService, NoActiveFiscalYearError } from '../../core/accounting/fiscal-years.service';
import { AuthService } from '../../core/auth/auth.service';
import { CurrenciesService } from '../../core/currencies/currencies.service';
import { CurrencyLookupService } from '../../core/currencies/currency-lookup.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { AccountChartRowDto, AccountLookupDto } from '../../core/models/account.model';
import type { AccountingSettingDetailDto } from '../../core/models/accounting-setting.model';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';
import type { CurrencyDetailDto } from '../../core/models/currency.model';
import type { FiscalYearDetailDto } from '../../core/models/fiscal-year.model';
import type { OrganizationDetailDto } from '../../core/models/organization.model';
import {
  WarehouseCostingMethod,
  type WarehouseCostingMethodValue,
  type WarehouseDetailDto,
  type WarehouseListItemDto,
} from '../../core/models/warehouse.model';
import { buildEaglePermissionCode } from '../../core/permissions/permission-catalog';
import { buildOrganizationFormData } from '../../core/organizations/organization-form-data.util';
import {
  mergeOrganizationCurrencyLookup,
  normalizeGuidString,
} from '../../core/organizations/organization-dto-normalize';
import { OrganizationService } from '../../core/organizations/organization.service';
import { WarehousesService } from '../../core/warehouses/warehouses.service';
import {
  ACCOUNTING_AUTO_POST_SETTING_KEYS,
  LEDGER_PARENT_SETTING_KEYS,
  PAYROLL_SYSTEM_SETTING_KEYS,
  TREASURY_SETTING_KEYS,
  SystemSettingsService,
} from '../../core/system-settings/system-settings.service';
import { BankAccountsLookupService } from '../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../core/treasury/electronic-wallets-lookup.service';
import type { BankAccountLedgerLookupDto } from '../../core/models/ledger-dimension.model';
import type { ElectronicWalletLedgerLookupDto } from '../../core/models/ledger-dimension.model';
import { formatReportMoney } from '../accounting-reports/report-currency.util';
import { accountDisplayName } from '../accounts/account-tree.util';
import { formatReportError } from '../accounting-reports/report-errors.util';
import {
  filterCustomerLedgerParentAccounts,
  filterSupplierLedgerParentAccounts,
  filterTreasuryLedgerParentAccounts,
} from '../treasury/treasury-ledger.util';

const DECIMAL_PLACE_OPTIONS = [0, 1, 2, 3, 4, 5, 6] as const;

function parseSystemSettingBool(value: string | null | undefined, fallback = true): boolean {
  if (value === null || value === undefined) {
    return fallback;
  }
  return value.toLowerCase() !== 'false';
}

@Component({
  selector: 'app-accounting-settings',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './accounting-settings.component.html',
  styleUrls: ['../accounting-reports/rep-shared.scss', './accounting-settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountingSettingsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly accountsApi = inject(AccountsService);
  private readonly orgApi = inject(OrganizationService);
  private readonly currencyLookupApi = inject(CurrencyLookupService);
  private readonly currenciesApi = inject(CurrenciesService);
  private readonly fiscalYearsApi = inject(FiscalYearsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly systemSettingsApi = inject(SystemSettingsService);
  private readonly banksLookupApi = inject(BankAccountsLookupService);
  private readonly walletsLookupApi = inject(ElectronicWalletsLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly lang = this.i18n.lang;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly organizationPublicId = signal<string | null>(null);
  protected readonly orgDetail = signal<OrganizationDetailDto | null>(null);
  protected readonly accounts = signal<AccountLookupDto[]>([]);
  protected readonly chartAccounts = signal<AccountChartRowDto[]>([]);
  protected readonly bankOptions = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly walletOptions = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly currencyDetail = signal<CurrencyDetailDto | null>(null);
  protected readonly fiscalYear = signal<FiscalYearDetailDto | null>(null);
  protected readonly defaultWarehouse = signal<WarehouseDetailDto | null>(null);
  protected readonly lastSavedAt = signal<Date | null>(null);
  protected readonly integrationFormTick = signal(0);

  protected readonly integrationItems = computed(() => {
    this.integrationFormTick();
    const values = this.form.getRawValue();
    return [
      {
        key: 'sales',
        icon: 'receipt_long',
        labelKey: 'accountingSettings.autoPostSales',
        autoPostEnabled: values.autoPostSalesInvoices,
      },
      {
        key: 'purchases',
        icon: 'shopping_cart',
        labelKey: 'accountingSettings.autoPostPurchase',
        autoPostEnabled: values.autoPostPurchaseInvoices,
      },
      {
        key: 'payroll',
        icon: 'groups',
        labelKey: 'accountingSettings.autoPostPayroll',
        autoPostEnabled: values.autoPostPayroll,
      },
    ] as const;
  });

  protected readonly decimalPlaceOptions = DECIMAL_PLACE_OPTIONS;
  protected readonly WarehouseCostingMethod = WarehouseCostingMethod;

  private initialCurrencyPublicId = '';
  private initialDecimalPlaces = 2;
  private initialFiscalStart = '';
  private initialCostingMethod: WarehouseCostingMethodValue = WarehouseCostingMethod.WeightedAverage;
  private initialAutoPostSales = true;
  private initialAutoPostPurchases = true;
  private initialAutoPostPayroll = true;
  private initialPayrollExpenseAccountPublicId = '';
  private initialCashLedgerParentAccountPublicId = '';
  private initialBankLedgerParentAccountPublicId = '';
  private initialWalletLedgerParentAccountPublicId = '';
  private initialCustomerLedgerParentAccountPublicId = '';
  private initialSupplierLedgerParentAccountPublicId = '';
  private initialTreasuryPostingEnabled = true;
  private accountingDtoAutoPostSales = true;

  protected readonly treasuryLedgerParentAccounts = computed(() =>
    filterTreasuryLedgerParentAccounts(this.chartAccounts()),
  );
  protected readonly customerLedgerParentAccounts = computed(() =>
    filterCustomerLedgerParentAccounts(this.chartAccounts()),
  );
  protected readonly supplierLedgerParentAccounts = computed(() =>
    filterSupplierLedgerParentAccounts(this.chartAccounts()),
  );

  protected readonly form = this.fb.nonNullable.group({
    defaultSalesRevenueAccountPublicId: [''],
    defaultSalesReturnAccountPublicId: [''],
    defaultPurchaseAccountPublicId: [''],
    defaultPurchaseReturnAccountPublicId: [''],
    defaultGrniAccountPublicId: [''],
    defaultCommissionExpenseAccountPublicId: [''],
    defaultCommissionPayableAccountPublicId: [''],
    maintenanceRevenueAccountPublicId: [''],
    maintenanceCogsAccountPublicId: [''],
    maintenanceInventoryAccountPublicId: [''],
    openingBalancesCounterpartAccountPublicId: [''],
    inventoryAdjustmentGainAccountPublicId: [''],
    inventoryAdjustmentLossAccountPublicId: [''],
    inventoryDamageExpenseAccountPublicId: [''],
    inventoryExpiryLossAccountPublicId: [''],
    defaultNotesReceivableAccountPublicId: [''],
    defaultNotesPayableAccountPublicId: [''],
    defaultCardBankAccountPublicId: [''],
    defaultInstapayBankAccountPublicId: [''],
    defaultElectronicWalletPublicId: [''],
    autoPostSalesInvoices: [true],
    autoPostPurchaseInvoices: [true],
    autoPostPayroll: [true],
    payrollExpenseAccountPublicId: [''],
    cashLedgerParentAccountPublicId: [''],
    bankLedgerParentAccountPublicId: [''],
    walletLedgerParentAccountPublicId: [''],
    customerLedgerParentAccountPublicId: [''],
    supplierLedgerParentAccountPublicId: [''],
    treasuryPostingEnabled: [true],
    defaultCurrencyPublicId: [''],
    currencyDecimalPlaces: [2],
    fiscalYearStartDate: [''],
    inventoryCostingMethod: [WarehouseCostingMethod.WeightedAverage as WarehouseCostingMethodValue],
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('accountingSettings.noPermission'), 'accounting-settings-perm-0');
      }
      if (!this.hasEditPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('accountingSettings.noEditPermission'), 'accounting-settings-perm-1');
      }
    });

    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: () => this.load(), error: () => this.load() });

      this.form.controls.defaultCurrencyPublicId.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((id) => this.loadCurrencyDetail(id));

      merge(
        this.form.controls.autoPostSalesInvoices.valueChanges,
        this.form.controls.autoPostPurchaseInvoices.valueChanges,
        this.form.controls.autoPostPayroll.valueChanges,
      )
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.integrationFormTick.update((n) => n + 1));
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission(ACCOUNTING_SETTING_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission(ACCOUNTING_SETTING_PERMISSIONS.edit);
  }

  protected canEditOrganization(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.organization', 'Edit'));
  }

  protected canEditCurrency(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.currency', 'Edit'));
  }

  protected canEditFiscalYear(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('accounting.fiscal-year', 'Edit'));
  }

  protected canEditWarehouse(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.warehouse', 'Edit'));
  }

  protected canEditCoreSettings(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.settings', 'Edit'));
  }

  protected autoPostTogglesDisabled(): boolean {
    return !this.hasEditPermission() || !this.canEditCoreSettings();
  }

  protected autoPostSystemSettingsHintVisible(): boolean {
    return this.hasEditPermission() && !this.canEditCoreSettings();
  }

  protected fiscalYearLocked(): boolean {
    return !!this.fiscalYear()?.isClosed;
  }

  protected currencyFieldDisabled(): boolean {
    return !this.canEditOrganization() || !this.hasEditPermission();
  }

  protected decimalFieldDisabled(): boolean {
    return !this.canEditCurrency() || !this.hasEditPermission() || !this.currencyDetail();
  }

  protected fiscalStartDisabled(): boolean {
    return (
      !this.canEditFiscalYear() ||
      !this.hasEditPermission() ||
      !this.fiscalYear() ||
      this.fiscalYearLocked()
    );
  }

  protected inventoryMethodDisabled(): boolean {
    return !this.canEditWarehouse() || !this.hasEditPermission() || !this.defaultWarehouse();
  }

  protected accountLabel(a: AccountLookupDto): string {
    const name = accountDisplayName(a, this.lang());
    return a.code ? `${a.code} - ${name}` : name;
  }

  protected selectedAccountLabel(controlName: string): string {
    const id = normalizeGuidString(String(this.form.get(controlName)?.value ?? ''));
    if (!id) {
      return '';
    }
    const acc = this.accounts().find((a) => normalizeGuidString(a.publicId) === id);
    return acc ? this.accountLabel(acc) : '';
  }

  protected chartAccountLabel(a: AccountChartRowDto): string {
    const name = accountDisplayName(a, this.lang());
    return a.code ? `${a.code} - ${name}` : name;
  }

  protected selectedChartAccountLabel(controlName: string): string {
    const id = normalizeGuidString(String(this.form.get(controlName)?.value ?? ''));
    if (!id) {
      return '';
    }
    const row = this.chartAccounts().find((a) => normalizeGuidString(a.publicId) === id);
    return row ? this.chartAccountLabel(row) : '';
  }

  protected treasuryLedgerParentsDisabled(): boolean {
    return !this.hasEditPermission() || !this.canEditCoreSettings();
  }

  protected selectedBankLabel(controlName: string): string {
    const id = normalizeGuidString(String(this.form.get(controlName)?.value ?? ''));
    if (!id) {
      return '';
    }
    const bank = this.bankOptions().find((b) => normalizeGuidString(b.publicId) === id);
    return bank ? this.bankLabel(bank) : '';
  }

  protected selectedWalletLabel(controlName: string): string {
    const id = normalizeGuidString(String(this.form.get(controlName)?.value ?? ''));
    if (!id) {
      return '';
    }
    const wallet = this.walletOptions().find((w) => normalizeGuidString(w.publicId) === id);
    return wallet ? this.walletLabel(wallet) : '';
  }

  protected walletLabel(w: ElectronicWalletLedgerLookupDto): string {
    const name = this.lang() === 'en' ? w.nameEn || w.nameAr : w.nameAr || w.nameEn;
    return `${w.code} — ${name}`;
  }

  protected currencyOptionLabel(c: CodeLookupItem): string {
    const name = this.lang() === 'ar' ? c.nameAr : c.nameEn;
    return `${name} (${c.code})`;
  }

  protected closingDualApprovalDesc(): string {
    const selectedId = normalizeGuidString(this.form.controls.defaultCurrencyPublicId.value);
    const fromList = this.currencies().find((c) => normalizeGuidString(c.publicId) === selectedId)?.code;
    const code =
      fromList?.trim() ||
      this.orgDetail()?.defaultCurrencyCode?.trim() ||
      this.auth.user()?.systemUiPreferences?.defaultCurrencyCode?.trim() ||
      null;
    const amount = formatReportMoney(10_000, this.lang(), code);
    return this.i18n.translate('accountingSettings.closingDualDesc', { amount });
  }

  protected decimalFormatPreview(): string {
    const places = this.form.controls.currencyDecimalPlaces.value;
    const zeros = '0'.repeat(Math.max(0, Math.min(6, places)));
    return this.lang() === 'ar'
      ? `${zeros} (${places === 2 ? 'منزلتين' : `${places} منازل`})`
      : `${zeros} (${places} decimal place${places === 1 ? '' : 's'})`;
  }

  protected footerLastModified(): string {
    const user = this.auth.user();
    const name =
      (this.lang() === 'ar' ? user?.fullNameAr : user?.fullNameEn)?.trim() ||
      user?.userName?.trim() ||
      '—';
    const at = this.lastSavedAt();
    const date = at
      ? new Intl.DateTimeFormat(this.lang() === 'ar' ? 'ar-SA' : 'en-GB', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(at)
      : this.i18n.translate('accountingSettings.footerNotSavedYet');
    return this.i18n.translate('accountingSettings.footerLastModified', { name, date });
  }

  protected save(): void {
    const orgId = this.organizationPublicId();
    if (!orgId || !this.hasEditPermission()) {
      return;
    }
    const raw = this.form.getRawValue();
    const org = this.orgDetail();
    const fy = this.fiscalYear();
    const wh = this.defaultWarehouse();
    const cur = this.currencyDetail();

    this.saving.set(true);
    const settings$ = this.settingsApi.upsert(orgId, {
      defaultSalesRevenueAccountPublicId: raw.defaultSalesRevenueAccountPublicId || null,
      defaultSalesReturnAccountPublicId: raw.defaultSalesReturnAccountPublicId || null,
      defaultPurchaseAccountPublicId: raw.defaultPurchaseAccountPublicId || null,
      defaultPurchaseReturnAccountPublicId: raw.defaultPurchaseReturnAccountPublicId || null,
      defaultGrniAccountPublicId: raw.defaultGrniAccountPublicId || null,
      defaultCommissionExpenseAccountPublicId: raw.defaultCommissionExpenseAccountPublicId || null,
      defaultCommissionPayableAccountPublicId: raw.defaultCommissionPayableAccountPublicId || null,
      maintenanceRevenueAccountPublicId: raw.maintenanceRevenueAccountPublicId || null,
      maintenanceCogsAccountPublicId: raw.maintenanceCogsAccountPublicId || null,
      maintenanceInventoryAccountPublicId: raw.maintenanceInventoryAccountPublicId || null,
      openingBalancesCounterpartAccountPublicId:
        raw.openingBalancesCounterpartAccountPublicId || null,
      inventoryAdjustmentGainAccountPublicId: raw.inventoryAdjustmentGainAccountPublicId || null,
      inventoryAdjustmentLossAccountPublicId: raw.inventoryAdjustmentLossAccountPublicId || null,
      inventoryDamageExpenseAccountPublicId: raw.inventoryDamageExpenseAccountPublicId || null,
      inventoryExpiryLossAccountPublicId: raw.inventoryExpiryLossAccountPublicId || null,
      defaultNotesReceivableAccountPublicId: raw.defaultNotesReceivableAccountPublicId || null,
      defaultNotesPayableAccountPublicId: raw.defaultNotesPayableAccountPublicId || null,
      defaultCardBankAccountPublicId: raw.defaultCardBankAccountPublicId || null,
      defaultInstapayBankAccountPublicId: raw.defaultInstapayBankAccountPublicId || null,
      defaultElectronicWalletPublicId: raw.defaultElectronicWalletPublicId || null,
      autoPostSalesInvoices: this.accountingDtoAutoPostSales,
    });

    const org$ =
      org &&
      this.canEditOrganization() &&
      normalizeGuidString(raw.defaultCurrencyPublicId) !== normalizeGuidString(this.initialCurrencyPublicId)
        ? this.orgApi.update(
            orgId,
            buildOrganizationFormData(org, {
              defaultCurrencyPublicId: raw.defaultCurrencyPublicId,
            }),
          )
        : of(undefined);

    const currency$ =
      cur &&
      this.canEditCurrency() &&
      raw.currencyDecimalPlaces !== this.initialDecimalPlaces
        ? this.currenciesApi.update(cur.publicId, {
            code: cur.code,
            nameAr: cur.nameAr,
            nameEn: cur.nameEn,
            symbol: cur.symbol,
            decimalPlaces: raw.currencyDecimalPlaces,
            isBaseCurrency: cur.isBaseCurrency,
            isActive: cur.isActive,
          })
        : of(undefined);

    const fiscal$ =
      fy &&
      this.canEditFiscalYear() &&
      !fy.isClosed &&
      raw.fiscalYearStartDate &&
      raw.fiscalYearStartDate !== this.initialFiscalStart
        ? this.fiscalYearsApi.update(fy.publicId, {
            nameAr: fy.nameAr,
            nameEn: fy.nameEn,
            startDate: raw.fiscalYearStartDate,
            endDate: fy.endDate,
          })
        : of(undefined);

    const warehouse$ =
      wh &&
      this.canEditWarehouse() &&
      raw.inventoryCostingMethod !== this.initialCostingMethod
        ? this.warehousesApi.update(wh.publicId, {
            code: wh.code,
            branchPublicId: wh.branchPublicId,
            nameAr: wh.nameAr,
            nameEn: wh.nameEn,
            isDefault: wh.isDefault,
            costingMethod: raw.inventoryCostingMethod,
            isActive: wh.isActive,
          })
        : of(undefined);

    const salesAuto$ =
      raw.autoPostSalesInvoices !== this.initialAutoPostSales
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              ACCOUNTING_AUTO_POST_SETTING_KEYS.sales,
              raw.autoPostSalesInvoices ? 'true' : 'false',
            ),
          )
        : of(undefined);

    const purchasesAuto$ =
      raw.autoPostPurchaseInvoices !== this.initialAutoPostPurchases
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              ACCOUNTING_AUTO_POST_SETTING_KEYS.purchases,
              raw.autoPostPurchaseInvoices ? 'true' : 'false',
            ),
          )
        : of(undefined);

    const payrollAuto$ =
      raw.autoPostPayroll !== this.initialAutoPostPayroll
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              PAYROLL_SYSTEM_SETTING_KEYS.autoPostToAccounting,
              raw.autoPostPayroll ? 'true' : 'false',
            ),
          )
        : of(undefined);

    const payrollAccount$ =
      raw.payrollExpenseAccountPublicId !== this.initialPayrollExpenseAccountPublicId
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              PAYROLL_SYSTEM_SETTING_KEYS.payrollExpenseAccountPublicId,
              raw.payrollExpenseAccountPublicId.trim() || null,
            ),
          )
        : of(undefined);

    const cashLedgerParent$ =
      raw.cashLedgerParentAccountPublicId !== this.initialCashLedgerParentAccountPublicId
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              LEDGER_PARENT_SETTING_KEYS.cash,
              raw.cashLedgerParentAccountPublicId.trim() || null,
            ),
          )
        : of(undefined);

    const bankLedgerParent$ =
      raw.bankLedgerParentAccountPublicId !== this.initialBankLedgerParentAccountPublicId
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              LEDGER_PARENT_SETTING_KEYS.banks,
              raw.bankLedgerParentAccountPublicId.trim() || null,
            ),
          )
        : of(undefined);

    const walletLedgerParent$ =
      raw.walletLedgerParentAccountPublicId !== this.initialWalletLedgerParentAccountPublicId
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              LEDGER_PARENT_SETTING_KEYS.wallets,
              raw.walletLedgerParentAccountPublicId.trim() || null,
            ),
          )
        : of(undefined);

    const customerLedgerParent$ =
      raw.customerLedgerParentAccountPublicId !== this.initialCustomerLedgerParentAccountPublicId
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              LEDGER_PARENT_SETTING_KEYS.customers,
              raw.customerLedgerParentAccountPublicId.trim() || null,
            ),
          )
        : of(undefined);

    const supplierLedgerParent$ =
      raw.supplierLedgerParentAccountPublicId !== this.initialSupplierLedgerParentAccountPublicId
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              LEDGER_PARENT_SETTING_KEYS.suppliers,
              raw.supplierLedgerParentAccountPublicId.trim() || null,
            ),
          )
        : of(undefined);

    const treasuryPosting$ =
      raw.treasuryPostingEnabled !== this.initialTreasuryPostingEnabled
        ? this.wrapSystemSettingUpdate(
            this.systemSettingsApi.updateByKey(
              TREASURY_SETTING_KEYS.postingEnabled,
              raw.treasuryPostingEnabled ? 'true' : 'false',
            ),
          )
        : of(undefined);

    settings$
      .pipe(
        switchMap((dto) =>
          forkJoin({
            dto: of(dto),
            org: org$,
            currency: currency$,
            fiscal: fiscal$,
            warehouse: warehouse$,
            salesAuto: salesAuto$,
            purchasesAuto: purchasesAuto$,
            payrollAuto: payrollAuto$,
            payrollAccount: payrollAccount$,
            cashLedgerParent: cashLedgerParent$,
            bankLedgerParent: bankLedgerParent$,
            walletLedgerParent: walletLedgerParent$,
            customerLedgerParent: customerLedgerParent$,
            supplierLedgerParent: supplierLedgerParent$,
            treasuryPosting: treasuryPosting$,
          }),
        ),
        switchMap(() => this.reloadAfterSave(orgId)),
        tap((currency) => {
          if (currency) {
            this.applyCurrencyDetail(currency);
          } else {
            this.applyDecimalFallback();
          }
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.lastSavedAt.set(new Date());
          this.toast.success(this.i18n.translate('accountingSettings.saved'));
        },
        error: (err) => this.error.set(formatReportError(this.i18n, err)),
      });
  }

  protected cancel(): void {
    const orgId = this.organizationPublicId();
    if (orgId) {
      this.loadData(orgId);
    }
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.orgApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (orgs) => {
          const first = orgs[0];
          if (!first) {
            this.loading.set(false);
            this.error.set(this.i18n.translate('accountingSettings.errorLoad'));
            return;
          }
          const pid = normalizeGuidString(first.publicId) || first.publicId;
          this.organizationPublicId.set(pid);
          this.loadData(pid);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(this.i18n.translate('accountingSettings.errorLoad'));
        },
      });
  }

  private loadData(orgId: string): void {
    this.loading.set(true);
    forkJoin({
      settings: this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null))),
      systemSettings: this.systemSettingsApi.lookup().pipe(catchError(() => of([]))),
      accounts: this.accountsApi.lookup(true, true).pipe(catchError(() => of([]))),
      chartAccounts: this.accountsApi.getChart(true).pipe(catchError(() => of([]))),
      orgDetail: this.orgApi.getDetail(orgId).pipe(catchError(() => of(null))),
      currencies: this.currencyLookupApi.getLookup().pipe(catchError(() => of([]))),
      fiscalYear: this.fiscalYearsApi.getCurrent().pipe(
        catchError((err) => {
          if (err instanceof NoActiveFiscalYearError) {
            return of(null);
          }
          return throwError(() => err);
        }),
      ),
      warehouses: this.warehousesApi
        .listPaged({ pageNumber: 1, pageSize: 100, includeInactive: false })
        .pipe(catchError(() => of({ items: [] }))),
      banks: this.banksLookupApi.lookup().pipe(catchError(() => of([]))),
      wallets: this.walletsLookupApi.lookup().pipe(catchError(() => of([]))),
    })
      .pipe(
        switchMap(({ settings, systemSettings, accounts, chartAccounts, orgDetail, currencies, fiscalYear, warehouses, banks, wallets }) => {
          this.accounts.set(accounts);
          this.chartAccounts.set(chartAccounts);
          this.bankOptions.set(banks);
          this.walletOptions.set(wallets);
          this.orgDetail.set(orgDetail);
          const merged = orgDetail
            ? mergeOrganizationCurrencyLookup(currencies, orgDetail)
            : currencies;
          this.currencies.set(merged);
          this.fiscalYear.set(fiscalYear);
          if (settings) {
            this.patchSettingsForm(settings);
          }
          this.patchAutoPostSystemSettings(systemSettings);
          this.patchLedgerParentSystemSettings(systemSettings);
          this.patchCurrencyRulesForm(orgDetail, fiscalYear, warehouses.items);
          const currencyId = normalizeGuidString(orgDetail?.defaultCurrencyPublicId ?? '');
          return currencyId
            ? this.currenciesApi.getByPublicId(currencyId).pipe(catchError(() => of(null)))
            : of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (currency) => {
          if (currency) {
            this.applyCurrencyDetail(currency);
          } else {
            this.applyDecimalFallback();
          }
        },
        error: (err) => this.error.set(formatReportError(this.i18n, err)),
      });
  }

  private reloadAfterSave(orgId: string) {
    return forkJoin({
      settings: this.settingsApi.getByOrganization(orgId),
      systemSettings: this.systemSettingsApi.lookup().pipe(catchError(() => of([]))),
      chartAccounts: this.accountsApi.getChart(true).pipe(catchError(() => of([]))),
      orgDetail: this.orgApi.getDetail(orgId),
      fiscalYear: this.fiscalYearsApi.getCurrent().pipe(
        catchError((err) => {
          if (err instanceof NoActiveFiscalYearError) {
            return of(null);
          }
          return throwError(() => err);
        }),
      ),
      warehouses: this.warehousesApi
        .listPaged({ pageNumber: 1, pageSize: 100, includeInactive: false })
        .pipe(catchError(() => of({ items: [] as WarehouseListItemDto[] }))),
    }).pipe(
      switchMap(({ settings, systemSettings, chartAccounts, orgDetail, fiscalYear, warehouses }) => {
        this.chartAccounts.set(chartAccounts);
        this.patchSettingsForm(settings);
        this.patchAutoPostSystemSettings(systemSettings);
        this.patchLedgerParentSystemSettings(systemSettings);
        this.orgDetail.set(orgDetail);
        this.fiscalYear.set(fiscalYear);
        this.patchCurrencyRulesForm(orgDetail, fiscalYear, warehouses.items);
        const currencyId = normalizeGuidString(orgDetail.defaultCurrencyPublicId ?? '');
        return currencyId
          ? this.currenciesApi.getByPublicId(currencyId).pipe(catchError(() => of(null)))
          : of(null);
      }),
    );
  }

  private loadCurrencyDetail(publicId: string): void {
    const id = normalizeGuidString(publicId);
    if (!id) {
      this.currencyDetail.set(null);
      this.applyDecimalFallback();
      return;
    }
    this.currenciesApi
      .getByPublicId(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (c) => this.applyCurrencyDetail(c),
        error: () => this.applyDecimalFallback(),
      });
  }

  private applyCurrencyDetail(c: CurrencyDetailDto): void {
    this.currencyDetail.set(c);
    this.form.controls.currencyDecimalPlaces.setValue(c.decimalPlaces, { emitEvent: false });
    this.initialDecimalPlaces = c.decimalPlaces;
  }

  private applyDecimalFallback(): void {
    const places = this.auth.user()?.systemUiPreferences?.numberDecimalPlaces ?? 2;
    this.form.controls.currencyDecimalPlaces.setValue(places, { emitEvent: false });
    this.initialDecimalPlaces = places;
  }

  private patchCurrencyRulesForm(
    org: OrganizationDetailDto | null,
    fy: FiscalYearDetailDto | null,
    warehouseRows: WarehouseListItemDto[],
  ): void {
    const currencyId = normalizeGuidString(org?.defaultCurrencyPublicId ?? '');
    this.initialCurrencyPublicId = currencyId;
    const start = fy?.startDate?.slice(0, 10) ?? '';
    this.initialFiscalStart = start;

    const defaultRow =
      warehouseRows.find((w) => w.isDefault) ?? warehouseRows[0] ?? null;

    this.form.patchValue(
      {
        defaultCurrencyPublicId: currencyId,
        fiscalYearStartDate: start,
      },
      { emitEvent: false },
    );

    if (defaultRow) {
      this.warehousesApi
        .getByPublicId(defaultRow.publicId)
        .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
        .subscribe((wh) => {
          this.defaultWarehouse.set(wh);
          if (wh) {
            this.initialCostingMethod = wh.costingMethod;
            this.form.controls.inventoryCostingMethod.setValue(wh.costingMethod, { emitEvent: false });
          }
        });
    } else {
      this.defaultWarehouse.set(null);
      this.initialCostingMethod = WarehouseCostingMethod.WeightedAverage;
    }
  }

  private wrapSystemSettingUpdate(obs: Observable<void>): Observable<void> {
    return obs.pipe(
      catchError((err) => {
        if (err instanceof HttpErrorResponse && err.status === 403) {
          return throwError(
            () =>
              new ApiBusinessError(
                this.i18n.translate('accountingSettings.systemSettingsPermissionRequired'),
                null,
                null,
              ),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  private patchAutoPostSystemSettings(items: { key: string; value: string | null }[]): void {
    const salesRow = items.find((i) => i.key === ACCOUNTING_AUTO_POST_SETTING_KEYS.sales);
    const purchasesRow = items.find((i) => i.key === ACCOUNTING_AUTO_POST_SETTING_KEYS.purchases);
    const payrollAutoRow = items.find(
      (i) => i.key === PAYROLL_SYSTEM_SETTING_KEYS.autoPostToAccounting,
    );
    const accountRow = items.find(
      (i) => i.key === PAYROLL_SYSTEM_SETTING_KEYS.payrollExpenseAccountPublicId,
    );
    const treasuryRow = items.find((i) => i.key === TREASURY_SETTING_KEYS.postingEnabled);

    const autoPostSales = parseSystemSettingBool(salesRow?.value);
    const autoPostPurchases = parseSystemSettingBool(purchasesRow?.value);
    const autoPostPayroll = parseSystemSettingBool(payrollAutoRow?.value);
    const treasuryPostingEnabled = parseSystemSettingBool(treasuryRow?.value);
    const accountId = normalizeGuidString(accountRow?.value ?? '') || accountRow?.value || '';

    this.initialAutoPostSales = autoPostSales;
    this.initialAutoPostPurchases = autoPostPurchases;
    this.initialAutoPostPayroll = autoPostPayroll;
    this.initialTreasuryPostingEnabled = treasuryPostingEnabled;
    this.initialPayrollExpenseAccountPublicId = accountId;

    this.form.patchValue(
      {
        autoPostSalesInvoices: autoPostSales,
        autoPostPurchaseInvoices: autoPostPurchases,
        autoPostPayroll: autoPostPayroll,
        treasuryPostingEnabled,
        payrollExpenseAccountPublicId: accountId,
      },
      { emitEvent: false },
    );
    this.integrationFormTick.update((n) => n + 1);
  }

  private patchLedgerParentSystemSettings(items: { key: string; value: string | null }[]): void {
    const cashRow = items.find((i) => i.key === LEDGER_PARENT_SETTING_KEYS.cash);
    const bankRow = items.find((i) => i.key === LEDGER_PARENT_SETTING_KEYS.banks);
    const walletRow = items.find((i) => i.key === LEDGER_PARENT_SETTING_KEYS.wallets);
    const customerRow = items.find((i) => i.key === LEDGER_PARENT_SETTING_KEYS.customers);
    const supplierRow = items.find((i) => i.key === LEDGER_PARENT_SETTING_KEYS.suppliers);

    const cashId = normalizeGuidString(cashRow?.value ?? '') || cashRow?.value || '';
    const bankId = normalizeGuidString(bankRow?.value ?? '') || bankRow?.value || '';
    const walletId = normalizeGuidString(walletRow?.value ?? '') || walletRow?.value || '';
    const customerId = normalizeGuidString(customerRow?.value ?? '') || customerRow?.value || '';
    const supplierId = normalizeGuidString(supplierRow?.value ?? '') || supplierRow?.value || '';

    this.initialCashLedgerParentAccountPublicId = cashId;
    this.initialBankLedgerParentAccountPublicId = bankId;
    this.initialWalletLedgerParentAccountPublicId = walletId;
    this.initialCustomerLedgerParentAccountPublicId = customerId;
    this.initialSupplierLedgerParentAccountPublicId = supplierId;

    this.form.patchValue(
      {
        cashLedgerParentAccountPublicId: cashId,
        bankLedgerParentAccountPublicId: bankId,
        walletLedgerParentAccountPublicId: walletId,
        customerLedgerParentAccountPublicId: customerId,
        supplierLedgerParentAccountPublicId: supplierId,
      },
      { emitEvent: false },
    );
  }

  private patchSettingsForm(dto: AccountingSettingDetailDto): void {
    this.accountingDtoAutoPostSales = dto.autoPostSalesInvoices;
    this.form.patchValue({
      defaultSalesRevenueAccountPublicId: dto.defaultSalesRevenueAccountPublicId ?? '',
      defaultSalesReturnAccountPublicId: dto.defaultSalesReturnAccountPublicId ?? '',
      defaultPurchaseAccountPublicId: dto.defaultPurchaseAccountPublicId ?? '',
      defaultPurchaseReturnAccountPublicId: dto.defaultPurchaseReturnAccountPublicId ?? '',
      defaultGrniAccountPublicId: dto.defaultGrniAccountPublicId ?? '',
      defaultCommissionExpenseAccountPublicId: dto.defaultCommissionExpenseAccountPublicId ?? '',
      defaultCommissionPayableAccountPublicId: dto.defaultCommissionPayableAccountPublicId ?? '',
      maintenanceRevenueAccountPublicId: dto.maintenanceRevenueAccountPublicId ?? '',
      maintenanceCogsAccountPublicId: dto.maintenanceCogsAccountPublicId ?? '',
      maintenanceInventoryAccountPublicId: dto.maintenanceInventoryAccountPublicId ?? '',
      openingBalancesCounterpartAccountPublicId:
        dto.openingBalancesCounterpartAccountPublicId ?? '',
      inventoryAdjustmentGainAccountPublicId: dto.inventoryAdjustmentGainAccountPublicId ?? '',
      inventoryAdjustmentLossAccountPublicId: dto.inventoryAdjustmentLossAccountPublicId ?? '',
      inventoryDamageExpenseAccountPublicId: dto.inventoryDamageExpenseAccountPublicId ?? '',
      inventoryExpiryLossAccountPublicId: dto.inventoryExpiryLossAccountPublicId ?? '',
      defaultNotesReceivableAccountPublicId: dto.defaultNotesReceivableAccountPublicId ?? '',
      defaultNotesPayableAccountPublicId: dto.defaultNotesPayableAccountPublicId ?? '',
      defaultCardBankAccountPublicId: dto.defaultCardBankAccountPublicId ?? '',
      defaultInstapayBankAccountPublicId: dto.defaultInstapayBankAccountPublicId ?? '',
      defaultElectronicWalletPublicId: dto.defaultElectronicWalletPublicId ?? '',
    });
  }

  protected bankLabel(b: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
    return `${b.code} — ${name}`;
  }
}
