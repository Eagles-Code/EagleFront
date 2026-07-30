import { createToastSuccessSignal, createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpClient } from '@angular/common/http';import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewEncapsulation,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Subject,
  catchError,
  debounceTime,
  finalize,
  forkJoin,
  firstValueFrom,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  downloadDocumentAttachment,
  mapAttachmentsFromDetail,
} from '../../../../core/document-attachment/document-attachment-actions.util';
import {
  DocumentAttachmentsSectionComponent,
  type DocumentAttachmentItem,
} from '../../../../core/document-attachment/document-attachments-section.component';
import { BranchesService } from '../../../../core/branches/branches.service';
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { EmployeesService } from '../../../../core/hr/employees.service';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { EmployeeLookupItemDto } from '../../../../core/models/employee.model';
import type { PartnerListItemDto } from '../../../../core/models/partner.model';
import { PartnerType } from '../../../../core/models/partner.model';
import type { ProductDetailDto } from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import type { UserListItemDto } from '../../../../core/models/users.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import {
  DocumentStatus,
  SalesInvoicePaymentMethod,
  SalesSettlementTerms,
  type SalesInvoiceDetailDto,
  type SalesInvoiceDraftPayload,
  type SalesInvoicePaymentMethodValue,
  type SalesSettlementTermsValue,
} from '../../../../core/sales/sales-invoice.model';
import {
  authHasSalesInvoiceApprovePermission,
  authHasSalesInvoiceCreatePermission,
  authHasSalesInvoiceEditPermission,
} from '../../../../core/sales/sales-invoice-permissions';
import { resolveSalesInvoiceError } from '../../../../core/sales/sales-invoice-error.util';
import { SalesInvoicesService } from '../../../../core/sales/sales-invoices.service';
import { SalesPrintService } from '../../../../core/sales/sales-print.service';
import { SalesPosService } from '../../../../core/sales/sales-pos.service';
import { TaxRatesService } from '../../../../core/tax-rates/tax-rates.service';
import { UsersService } from '../../../../core/users/users.service';
import {
  filterOpeningBalanceProducts,
  mergeLookupWithListBarcodes,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../../core/products/product-opening-catalog.util';
import { InventorySerialStatus } from '../../../../core/inventory/inventory-serial.model';
import { InventorySerialsService } from '../../../../core/inventory/inventory-serials.service';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../../core/treasury/electronic-wallets-lookup.service';
import { AccountingSettingsService } from '../../../../core/accounting/accounting-settings.service';
import { CostCentersService } from '../../../../core/accounting/cost-centers.service';
import type { CostCenterLookupDto } from '../../../../core/models/cost-center.model';
import { OrganizationService } from '../../../../core/organizations/organization.service';
import type {
  BankAccountLedgerLookupDto,
  ElectronicWalletLedgerLookupDto,
} from '../../../../core/models/ledger-dimension.model';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';
import {
  usesBankPayment,
  usesChequePayment,
  usesWalletPayment,
  resolveDefaultBankPublicId,
  resolveDefaultWalletPublicId,
} from '../../../../core/treasury/payment-method.util';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { ReportCurrencyService } from '../../../accounting-reports/report-currency.service';
import {
  SalesLineTrackingModalComponent,
  type SalesLineTrackingConfirm,
  type SalesLineTrackingProductInput,
} from '../../shared/sales-line-tracking-modal/sales-line-tracking-modal.component';
import {
  assertSerialsNotUsed,
  hasDuplicateSerialsInLines,
  isSerialUsedInLines,
  normalizeSerialKey,
} from '../../shared/sales-serial-validation.util';
import {
  calcDocumentTotals,
  calcSalesLineAmounts,
  inferSettlementTerms,
  resolveDefaultTaxRate,
  roundMoney,
  saveSalesInvoicePostPrefs,
} from '../sales-invoice.util';
import type { SalesQuotationDefaultTaxRate } from '../../sales-quotations/sales-quotation.util';

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const CUSTOMER_SEARCH_DEBOUNCE_MS = 300;
const PRODUCT_CATALOG_PAGE_SIZE = 200;

interface DraftLine {
  id: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  batchPublicId: string | null;
  batchNo: string | null;
  serialNumbers: string[];
  hasSerial: boolean;
  hasBatch: boolean;
  trackInventory: boolean;
}

function newLocalLineId(): string {
  return `local-${crypto.randomUUID()}`;
}

@Component({
  selector: 'app-add-edit-sales-invoice',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    DecimalPipe,
    FormFieldFooterComponent,
    SalesLineTrackingModalComponent,
    DocumentAttachmentsSectionComponent,
  ],
  templateUrl: './add-edit-sales-invoice.component.html',
  styleUrls: [
    '../../../inventory/inventory-transfers/_inventory-document-form.scss',
    '../../../inventory/inventory-transfers/add-edit-inventory-transfer/add-edit-inventory-transfer.component.scss',
    '../../_sales-badges.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditSalesInvoiceComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly SalesSettlementTerms = SalesSettlementTerms;
  protected readonly SalesInvoicePaymentMethod = SalesInvoicePaymentMethod;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(SalesInvoicesService);
  private readonly posApi = inject(SalesPosService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly usersApi = inject(UsersService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly taxRatesApi = inject(TaxRatesService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly salesPrint = inject(SalesPrintService);
  private readonly serialsApi = inject(InventorySerialsService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly orgApi = inject(OrganizationService);
  private readonly http = inject(HttpClient);

  private readonly productSearchRequest = new Subject<string>();
  private readonly customerSearchRequest = new Subject<string>();

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly addingLine = signal(false);  protected readonly isCreate = signal(true);
  protected readonly invoicePublicId = signal<string | null>(null);
  protected readonly documentNo = signal('');
  protected readonly rowVersion = signal<string | null>(null);
  protected readonly lines = signal<DraftLine[]>([]);
  protected readonly attachments = signal<DocumentAttachmentItem[]>([]);
  protected readonly attachmentUploadBusy = signal(false);
  protected readonly attachmentDownloadBusyId = signal<string | null>(null);

  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly salesUsers = signal<UserListItemDto[]>([]);
  protected readonly drivers = signal<EmployeeLookupItemDto[]>([]);
  protected readonly costCenterOptions = signal<CostCenterLookupDto[]>([]);
  protected readonly currencyPublicId = signal('');
  protected readonly currencyCode = signal('');
  protected readonly includeTax = signal(false);
  protected readonly defaultTaxRate = signal<SalesQuotationDefaultTaxRate | null>(null);

  protected readonly productSearch = signal('');
  protected readonly barcode = signal('');
  protected readonly productId = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productCatalogLoading = signal(false);
  protected readonly selectedProductDetail = signal<ProductDetailDto | null>(null);

  protected readonly customerSearch = signal('');
  protected readonly customerPickerOpen = signal(false);
  protected readonly customerOptions = signal<PartnerListItemDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);
  protected readonly customerSearchLoading = signal(false);
  protected readonly selectedCustomer = signal<PartnerListItemDto | null>(null);

  protected readonly branchId = signal('');
  protected readonly warehousePublicId = signal('');
  protected readonly showFieldErrors = signal(false);
  private readonly isDirty = signal(false);

  protected readonly draftQty = signal('1');
  protected readonly draftUnitPrice = signal('0');

  protected readonly trackingModalOpen = signal(false);
  protected readonly trackingProduct = signal<SalesLineTrackingProductInput | null>(null);
  protected readonly pendingTrackingQty = signal(1);
  protected readonly pendingTrackingPrice = signal(0);
  protected readonly editingLineId = signal<string | null>(null);
  protected readonly pendingTrackingInitialSerials = signal<string[]>([]);
  protected readonly pendingTrackingInitialBatchId = signal<string | null>(null);

  protected readonly reservedSerialNumbers = computed(() => {
    const editId = this.editingLineId();
    return this.lines()
      .filter((line) => line.id !== editId)
      .flatMap((line) => line.serialNumbers.filter(Boolean));
  });

  /**
   * Keeps inline serial edits safe:
   * - true  => serial is verified/acceptable to save
   * - false => serial is missing/invalid and saving must be blocked
   *
   * Modal-based confirmations already validate server-side, so they set this to true.
   */
  protected readonly serialLineVerified = signal<Record<string, boolean>>({});

  protected readonly settlementTerms = signal<SalesSettlementTermsValue>(SalesSettlementTerms.Cash);
  protected readonly paymentMethod = signal<SalesInvoicePaymentMethodValue>(SalesInvoicePaymentMethod.Cash);

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    invoiceDate: [this.todayIso(), Validators.required],
    dueDate: [''],
    exchangeRate: [1, [Validators.required, Validators.min(0.0001)]],
    settlementTerms: [SalesSettlementTerms.Cash as SalesSettlementTermsValue, Validators.required],
    paidAmount: [0, [Validators.min(0)]],
    paymentMethod: [SalesInvoicePaymentMethod.Cash as SalesInvoicePaymentMethodValue],
    paymentBankAccountPublicId: [''],
    paymentElectronicWalletPublicId: [''],
    paymentInstrumentNo: [''],
    salesPersonUserPublicId: [''],
    costCenterPublicId: [''],
    isDelivery: [false],
    deliveryFee: [0, [Validators.min(0)]],
    deliveryDriverEmployeePublicId: [''],
    notesAr: [''],
    notesEn: [''],
    headerDiscount: [0, [Validators.min(0)]],
  });

  protected readonly lineDraft = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    unitPublicId: ['', Validators.required],
    qty: [1, [Validators.required, Validators.min(0.0001)]],
    unitPrice: [0, [Validators.required, Validators.min(0)]],
  });

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.productSearch().trim();
    if (!q) return [];
    const local = filterOpeningBalanceProducts(this.productOptions(), q, 15);
    const seen = new Set(local.map((p) => p.publicId));
    const merged = [...local];
    for (const row of this.apiProductHints()) {
      if (!seen.has(row.publicId)) {
        seen.add(row.publicId);
        merged.push(row);
      }
    }
    return merged.slice(0, 20);
  });

  protected readonly filteredCustomerSuggestions = computed(() => this.customerOptions().slice(0, 20));
  protected readonly canPickProducts = computed(() => Boolean(this.branchId().trim() && this.warehousePublicId().trim()));
  protected readonly hasUnsavedChanges = computed(() => this.isDirty());
  protected readonly canUploadAttachments = computed(() => Boolean(this.invoicePublicId() && !this.isCreate()));
  protected readonly canApprove = computed(() => authHasSalesInvoiceApprovePermission(this.auth));

  protected readonly branchFieldErrorKeys: Record<string, string> = {
    required: 'salesInvoiceForm.validationBranchRequired',
  };

  protected readonly warehouseFieldErrorKeys: Record<string, string> = {
    required: 'salesInvoiceForm.validationWarehouseRequired',
  };

  protected readonly exchangeRateErrorKeys: Record<string, string> = {
    required: 'salesInvoiceForm.validationExchangeRateRequired',
    min: 'salesInvoiceForm.validationExchangeRateRequired',
  };

  protected readonly isCashSettlement = computed(() => this.settlementTerms() === SalesSettlementTerms.Cash);
  protected readonly usesBankPayment = computed(() => usesBankPayment(this.paymentMethod()));
  protected readonly usesChequePayment = computed(() => usesChequePayment(this.paymentMethod()));
  protected readonly usesWalletPayment = computed(() => usesWalletPayment(this.paymentMethod()));
  protected readonly isDeliveryOn = toSignal(
    this.form.controls.isDelivery.valueChanges.pipe(startWith(this.form.controls.isDelivery.value)),
    { initialValue: this.form.controls.isDelivery.value },
  );
  protected readonly deliveryFeeAmount = toSignal(
    this.form.controls.deliveryFee.valueChanges.pipe(
      startWith(this.form.controls.deliveryFee.value),
      map((v) => Number(v) || 0),
    ),
    { initialValue: Number(this.form.controls.deliveryFee.value) || 0 },
  );
  protected readonly headerDiscountAmount = toSignal(
    this.form.controls.headerDiscount.valueChanges.pipe(
      startWith(this.form.controls.headerDiscount.value),
      map((v) => Number(v) || 0),
    ),
    { initialValue: Number(this.form.controls.headerDiscount.value) || 0 },
  );
  protected readonly paidAmountValue = toSignal(
    this.form.controls.paidAmount.valueChanges.pipe(
      startWith(this.form.controls.paidAmount.value),
      map((v) => Number(v) || 0),
    ),
    { initialValue: Number(this.form.controls.paidAmount.value) || 0 },
  );
  protected readonly effectiveTaxRatePercent = computed(() => (this.includeTax() ? (this.defaultTaxRate()?.rate ?? 0) : 0));
  protected readonly deliveryFee = computed(() => (this.isDeliveryOn() ? this.deliveryFeeAmount() : 0));
  protected readonly totals = computed(() => {
    const base = calcDocumentTotals(this.lines(), this.deliveryFee());
    const headerDisc = this.headerDiscountAmount();
    if (headerDisc <= 0) return base;
    const netTotal = roundMoney(Math.max(0, base.netTotal - headerDisc));
    return {
      ...base,
      discountAmount: roundMoney(base.discountAmount + headerDisc),
      netTotal,
    };
  });
  protected readonly totalItems = computed(() => this.lines().length);
  protected readonly remainingAmount = computed(() =>
    roundMoney(Math.max(0, this.totals().netTotal - this.paidAmountValue())),
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesInvoiceForm.noPermission'), 'add-edit-sales-invoice-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.invoicePublicId.set(pid && !isNew ? pid : null);

    this.loadLookups();
    this.setupSearchStreams();
    this.setupFormWatchers();

    if (pid && !isNew) {
      this.loadInvoice(pid);
    } else {
      this.loading.set(false);
    }
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasSalesInvoiceCreatePermission(this.auth)
      : authHasSalesInvoiceEditPermission(this.auth);
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected currencyLabel(c: CodeLookupItem): string {
    const name = this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
    return `${name} (${c.code})`;
  }

  protected resolvedCurrencyLabel(): string {
    const match = this.currencies().find((c) => c.publicId === this.currencyPublicId());
    if (match) {
      return this.currencyLabel(match);
    }
    const code = this.currencyCode().trim() || this.reportCurrency.defaultCurrencyCode()?.trim() || '';
    return code ? this.reportCurrency.currencyLabel(code, this.i18n.lang()) : '—';
  }

  protected userLabel(u: UserListItemDto): string {
    const name = this.i18n.lang() === 'en' ? u.fullNameEn || u.fullNameAr : u.fullNameAr || u.fullNameEn;
    return `${name} (${u.userName})`;
  }

  protected driverLabel(e: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? e.displayNameEn : e.displayNameAr;
  }

  protected customerOptionLabel(p: PartnerListItemDto): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected productOptionLabel(p: OpeningBalanceProductOption): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected lineProductName(line: DraftLine): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected cancel(): void {
    void this.router.navigate(['/app/sales/invoices']);
  }

  protected lineTaxLabel(): string {
    const rate = this.effectiveTaxRatePercent();
    if (rate <= 0) {
      return '—';
    }
    const inclusive = this.i18n.lang() === 'en' ? 'inclusive' : 'شامل';
    return `${rate}% (${inclusive})`;
  }

  protected taxRateLabel(): string {
    const rate = this.effectiveTaxRatePercent();
    return rate > 0 ? String(rate) : '0';
  }

  protected defaultTaxLabel(): string {
    const tax = this.defaultTaxRate();
    if (!tax) return '—';
    return this.i18n.lang() === 'en' ? tax.nameEn : tax.nameAr;
  }

  protected onIncludeTaxChange(enabled: boolean): void {
    this.includeTax.set(enabled);
    this.recalcAllLines();
    this.syncPaidAmount();
    this.markDirty();
  }

  protected canPreviewDocument(): boolean {
    return Boolean(this.invoicePublicId()?.trim()) && !this.isCreate();
  }

  protected previewDocument(): void {
    const publicId = this.invoicePublicId();
    if (!publicId) return;
    this.salesPrint
      .printInvoice(publicId, { fileName: this.documentNo() || 'sales-invoice' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  protected testPrint(): void {
    this.previewDocument();
  }

  protected shareDocument(): void {
    const publicId = this.invoicePublicId();
    if (!publicId || typeof window === 'undefined') return;
    const url = `${window.location.origin}/app/sales/invoices/${publicId}`;
    if (navigator.share) {
      void navigator.share({ title: this.documentNo() || 'sales-invoice', url }).catch(() => undefined);
      return;
    }
    void navigator.clipboard?.writeText(url);
    this.success.set(this.i18n.translate('salesInvoiceForm.shareCopied'));
  }

  protected onAttachmentUpload(file: File): void {
    const pid = this.invoicePublicId();
    if (!pid || !this.canUploadAttachments()) return;
    this.attachmentUploadBusy.set(true);    this.api
      .uploadAttachment(pid, file, file.name)
      .pipe(
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.reloadAttachments(pid),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected onAttachmentDelete(attachmentPublicId: string): void {
    const pid = this.invoicePublicId();
    if (!pid || !this.canUploadAttachments()) return;
    this.attachmentUploadBusy.set(true);    this.api
      .deleteAttachment(pid, attachmentPublicId)
      .pipe(
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.reloadAttachments(pid),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected onAttachmentDownload(item: DocumentAttachmentItem): void {
    const pid = this.invoicePublicId();
    if (!pid) return;
    this.attachmentDownloadBusyId.set(item.publicId);
    downloadDocumentAttachment(
      this.http,
      this.api.attachmentDownloadPath(pid, item.publicId),
      item.fileName,
    )
      .pipe(
        finalize(() => this.attachmentDownloadBusyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected onBarcodeInput(value: string): void {
    this.barcode.set(value);
  }

  protected onBarcodeEnter(event: Event): void {
    event.preventDefault();
    this.scanBarcode();
  }

  protected scanBarcode(): void {
    const code = this.barcode().trim();
    const warehouseId = this.warehousePublicId().trim();
    if (!code || !warehouseId || !this.canPickProducts()) {
      return;
    }
    this.addingLine.set(true);
    this.posApi
      .scan(warehouseId, code)
      .pipe(
        finalize(() => this.addingLine.set(false)),
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((scan) => {
        this.barcode.set('');
        this.loadProductDetail(scan.productPublicId, true);
      });
  }

  protected saveDraft(): void {
    this.persist(false);
  }

  protected saveAndApprove(): void {
    this.persist(true);
  }

  protected onSettlementTermsChange(terms: SalesSettlementTermsValue): void {
    this.settlementTerms.set(terms);
    this.form.patchValue({ settlementTerms: terms }, { emitEvent: false });
    if (terms === SalesSettlementTerms.Credit) {
      this.form.patchValue({ paidAmount: 0 }, { emitEvent: false });
    } else {
      this.form.patchValue({ paidAmount: this.totals().netTotal }, { emitEvent: false });
      this.form.controls.dueDate.setValue('');
    }
    this.syncDueDateState();
    this.markDirty();
  }

  protected onPaymentMethodChange(method: SalesInvoicePaymentMethodValue): void {
    this.paymentMethod.set(method);
    const defaultBank = resolveDefaultBankPublicId(method, this.accountingSettings());
    const defaultWallet = resolveDefaultWalletPublicId(method, this.accountingSettings());
    this.form.patchValue(
      {
        paymentMethod: method,
        paymentBankAccountPublicId: defaultBank ?? '',
        paymentElectronicWalletPublicId: defaultWallet ?? '',
        paymentInstrumentNo: '',
      },
      { emitEvent: false },
    );
    this.markDirty();
  }

  protected walletLabel(w: ElectronicWalletLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn || w.nameAr : w.nameAr || w.nameEn;
    return `${w.code} — ${name}`;
  }

  protected bankLabel(b: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
    return `${b.code} — ${name}`;
  }

  protected onCustomerSearchInput(value: string): void {
    this.customerSearch.set(value);
    this.customerPickerOpen.set(true);
    this.customerSearchRequest.next(value);
  }

  protected selectCustomer(p: PartnerListItemDto): void {
    this.selectedCustomer.set(p);
    this.customerSearch.set(this.customerOptionLabel(p));
    this.customerPickerOpen.set(false);
    this.markDirty();
  }

  protected clearCustomer(): void {
    this.selectedCustomer.set(null);
    this.customerSearch.set('');
    this.markDirty();
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productId.set('');
    this.selectedProductDetail.set(null);
    this.productPickerOpen.set(value.trim().length > 0);
    if (!value.trim()) this.apiProductHints.set([]);
    this.productSearchRequest.next(value);
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.loadProductDetail(p.publicId, true);
  }

  protected addLine(): void {
    if (!this.canPickProducts()) return;
    const detail = this.selectedProductDetail();
    if (!detail) {
      this.error.set(this.i18n.translate('salesInvoiceForm.productNotReady'));
      return;
    }
    void this.tryAddLineFromDetail(detail);
  }

  protected draftQtyLocked(): boolean {
    return Boolean(this.selectedProductDetail()?.hasSerial);
  }

  protected lineSerialLabel(line: DraftLine): string {
    return line.serialNumbers.filter(Boolean).join(' · ');
  }

  protected onTrackingConfirmed(result: SalesLineTrackingConfirm): void {
    const editId = this.editingLineId();
    const detail = this.selectedProductDetail();

    if (editId) {
      if (!this.assertTrackingSerialsAvailable(result.serialNumbers, editId)) {
        return;
      }
      this.trackingModalOpen.set(false);
      this.clearTrackingEditState();
      this.updateLineTracking(editId, {
        batchPublicId: result.batchPublicId,
        batchNo: result.batchNo,
        serialNumbers: result.serialNumbers,
      });      return;
    }

    if (!detail) return;
    if (!this.assertTrackingSerialsAvailable(result.serialNumbers)) {
      return;
    }

    this.trackingModalOpen.set(false);
    this.clearTrackingEditState();

    if (detail.hasSerial && result.serialNumbers.length > 1) {
      for (const serial of result.serialNumbers) {
        this.pushLineFromProduct(detail, 1, this.pendingTrackingPrice(), result.batchPublicId ?? null, result.batchNo ?? null, [serial]);
      }
    } else {
      this.pushLineFromProduct(
        detail,
        this.pendingTrackingQty(),
        this.pendingTrackingPrice(),
        result.batchPublicId ?? null,
        result.batchNo ?? null,
        result.serialNumbers,
      );
    }
    this.resetLineDraft();
  }

  protected onTrackingCancelled(): void {
    this.trackingModalOpen.set(false);
    this.clearTrackingEditState();
  }

  protected openTrackingForLine(line: DraftLine): void {
    if (!line.hasSerial && !line.hasBatch) return;
    this.editingLineId.set(line.id);
    this.pendingTrackingInitialSerials.set([...line.serialNumbers]);
    this.pendingTrackingInitialBatchId.set(line.batchPublicId);
    this.trackingProduct.set({
      publicId: line.productPublicId,
      code: line.productCode,
      nameAr: line.productNameAr,
      nameEn: line.productNameEn,
      hasSerial: line.hasSerial,
      hasBatch: line.hasBatch,
      hasExpiry: true,
      trackInventory: line.trackInventory,
    });
    this.pendingTrackingQty.set(line.qty);
    this.pendingTrackingPrice.set(line.unitPrice);
    this.trackingModalOpen.set(true);
  }

  protected onLineSerialEnter(event: Event, line: DraftLine): void {
    event.preventDefault();
    const input = event.target as HTMLInputElement;
    void this.onLineSerialBlur(line, input.value);
  }

  protected async onLineSerialBlur(line: DraftLine, raw: string): Promise<void> {
    if (!line.hasSerial) return;
    const serial = raw.trim();
    const current = line.serialNumbers[0]?.trim() ?? '';
    if (serial === current) {      return;
    }

    if (!serial) {
      this.updateLineTracking(line.id, { serialNumbers: [] });      return;
    }

    const duplicate = isSerialUsedInLines(serial, this.lines(), line.id);
    if (duplicate) {
      this.updateLineTracking(line.id, { serialNumbers: [] });
      this.serialLineVerified.update((m) => ({ ...m, [line.id]: false }));
      this.error.set(this.i18n.translate('salesPos.trackingModal.serialDuplicate'));
      return;
    }

    const ok = await firstValueFrom(this.verifySerialInWarehouse(serial, line.productPublicId));
    if (!ok) {
      // Clear invalid serial so the user must enter the real one.
      this.updateLineTracking(line.id, { serialNumbers: [] });
      this.error.set(this.i18n.translate('salesPos.trackingModal.serialInvalid'));
      return;
    }

    this.updateLineTracking(line.id, { serialNumbers: [serial] });  }

  protected onLineQtyBlur(line: DraftLine, raw: string): void {
    if (line.hasSerial) return;
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) return;
    void this.applyLineQty(line, qty);
  }

  protected onLineUnitPriceBlur(line: DraftLine, raw: string): void {
    const unitPrice = Number(raw);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return;
    this.updateLine(line.id, { unitPrice });
  }

  protected removeLine(line: DraftLine): void {
    this.lines.update((rows) => rows.filter((l) => l.id !== line.id));
    this.serialLineVerified.update((m) => {
      const copy = { ...m };
      delete copy[line.id];
      return copy;
    });
    this.syncPaidAmount();
    this.markDirty();
  }

  private pushLineFromProduct(
    detail: ProductDetailDto,
    qty: number,
    unitPrice: number,
    batchPublicId: string | null,
    batchNo: string | null,
    serialNumbers: string[],
  ): void {
    if (detail.hasSerial && serialNumbers.length > 0 && !assertSerialsNotUsed(serialNumbers, this.lines())) {
      this.error.set(this.i18n.translate('salesPos.trackingModal.serialDuplicate'));
      return;
    }
    const unitId = normalizeGuidString(detail.salesUnitPublicId || detail.baseUnitPublicId);
    const unit = this.units().find((u) => normalizeGuidString(u.publicId) === unitId);
    const amounts = calcSalesLineAmounts(qty, unitPrice, 0, this.effectiveTaxRatePercent());
    const line: DraftLine = {
      id: newLocalLineId(),
      productPublicId: detail.publicId,
      productCode: detail.code,
      productNameAr: detail.nameAr,
      productNameEn: detail.nameEn,
      productVariantPublicId: null,
      unitPublicId: unitId,
      unitNameAr: unit?.nameAr ?? '',
      unitNameEn: unit?.nameEn ?? '',
      qty,
      unitPrice,
      ...amounts,
      batchPublicId,
      batchNo,
      serialNumbers,
      hasSerial: detail.hasSerial,
      hasBatch: detail.hasBatch,
      trackInventory: detail.trackInventory,
    };
    this.lines.update((rows) => [...rows, line]);
    this.serialLineVerified.update((m) => ({
      ...m,
      [line.id]: !line.hasSerial || line.serialNumbers.filter(Boolean).length > 0,
    }));
    this.syncPaidAmount();
    this.markDirty();  }

  private clearTrackingEditState(): void {
    this.editingLineId.set(null);
    this.pendingTrackingInitialSerials.set([]);
    this.pendingTrackingInitialBatchId.set(null);
  }

  private updateLineTracking(
    lineId: string,
    tracking: Pick<SalesLineTrackingConfirm, 'batchPublicId' | 'batchNo' | 'serialNumbers'>,
  ): void {
    const hasSerial = this.lines().find((l) => l.id === lineId)?.hasSerial ?? false;
    const serialCount = (tracking.serialNumbers ?? []).filter(Boolean).length;
    this.lines.update((rows) =>
      rows.map((l) => (l.id === lineId ? { ...l, ...tracking } : l)),
    );
    if (hasSerial) {
      this.serialLineVerified.update((m) => ({ ...m, [lineId]: serialCount > 0 }));
    }
    this.markDirty();
  }

  private assertTrackingSerialsAvailable(serials: string[], excludeLineId?: string): boolean {
    const cleaned = serials.map((value) => value.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return true;
    }
    if (!assertSerialsNotUsed(cleaned, this.lines(), excludeLineId)) {
      this.error.set(this.i18n.translate('salesPos.trackingModal.serialDuplicate'));
      return false;
    }
    const seen = new Set<string>();
    for (const serial of cleaned) {
      const key = normalizeSerialKey(serial);
      if (seen.has(key)) {
        this.error.set(this.i18n.translate('salesPos.trackingModal.serialDuplicate'));
        return false;
      }
      seen.add(key);
    }
    return true;
  }

  private verifySerialInWarehouse(serialNo: string, productPublicId: string) {
    const wh = this.warehousePublicId().trim();
    const sn = serialNo.trim();
    if (!wh || !sn) {
      return of(false);
    }
    return this.serialsApi
      .listPaged({
        pageNumber: 1,
        pageSize: 10,
        warehousePublicId: wh,
        productPublicId,
        serialNo: sn,
        status: InventorySerialStatus.InStock,
      })
      .pipe(
        map((page) =>
          (page.items ?? []).some((row) => row.serialNo.trim().toLowerCase() === sn.toLowerCase()),
        ),
        catchError(() => of(false)),
      );
  }

  private updateLine(lineId: string, patch: Partial<Pick<DraftLine, 'qty' | 'unitPrice'>>): void {
    this.lines.update((rows) =>
      rows.map((l) => {
        if (l.id !== lineId) return l;
        const qty = patch.qty ?? l.qty;
        const unitPrice = patch.unitPrice ?? l.unitPrice;
        return { ...l, ...patch, ...calcSalesLineAmounts(qty, unitPrice, 0, this.effectiveTaxRatePercent()) };
      }),
    );
    this.syncPaidAmount();
    this.markDirty();
  }

  private persist(goPost: boolean): void {
    if (!this.canAccessPage()) return;
    if (!this.selectedCustomer()?.publicId) {
      this.showFieldErrors.set(true);
      this.error.set(this.i18n.translate('salesInvoiceForm.validationCustomerRequired'));
      return;
    }
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    if (!this.validateDueDate()) return;
    if (this.lines().length === 0) {
      this.error.set(this.i18n.translate('salesInvoiceForm.needsLines'));
      return;
    }

    // Block save when serial edits are invalid/missing.
    {
      const lines = this.lines();
      const serialLines = lines.filter((l) => l.hasSerial);
      if (serialLines.length > 0) {
        const verifiedMap = this.serialLineVerified();
        for (const l of serialLines) {
          const serialCount = (l.serialNumbers ?? []).filter(Boolean).length;
          if (serialCount === 0 || verifiedMap[l.id] !== true) {
            if (!this.error()) {
              this.error.set(this.i18n.translate('salesPos.trackingModal.serialRequired'));
            }
            return;
          }
        }
        if (hasDuplicateSerialsInLines(lines)) {
          if (!this.error()) {
            this.error.set(this.i18n.translate('salesPos.trackingModal.serialDuplicate'));
          }
          return;
        }
      }
    }

    if (!this.currencyPublicId()) {
      this.error.set(this.i18n.translate('salesInvoiceForm.validationCurrencyRequired'));
      return;
    }
    if (this.includeTax() && !this.defaultTaxRate()) {
      this.error.set(this.i18n.translate('salesInvoiceForm.validationTaxRequired'));
      return;
    }

    this.saving.set(true);    const payload = this.buildPayload();
    const wasCreate = this.isCreate();

    const afterSave = (publicId: string) => {
      this.invoicePublicId.set(publicId);
      this.isCreate.set(false);
      this.isDirty.set(false);
      if (goPost) {
        saveSalesInvoicePostPrefs(publicId, {
          settlementTerms: this.settlementTerms(),
          paymentMethod: this.form.controls.paymentMethod.value,
          paymentSafePublicId: null,
          paymentBankAccountPublicId:
            this.form.controls.paymentBankAccountPublicId.value.trim() || null,
          paymentElectronicWalletPublicId:
            this.form.controls.paymentElectronicWalletPublicId.value.trim() || null,
          paymentReferenceNo: this.form.controls.paymentInstrumentNo.value.trim() || null,
          paidAmount: Number(this.form.controls.paidAmount.value) || 0,
        });
        void this.router.navigate(['/app/sales/invoices', publicId, 'post']);
        return;
      }
      this.success.set(this.i18n.translate('salesInvoiceForm.saveSuccess'));
      if (wasCreate) {
        void this.router.navigate(['/app/sales/invoices', publicId, 'edit'], { replaceUrl: true });
      } else {
        this.loadInvoice(publicId);
      }
    };

    const finalizeSave = () => this.saving.set(false);

    if (wasCreate) {
      this.api.createDraft(payload).pipe(finalize(finalizeSave)).subscribe({
        next: afterSave,
        error: (err) => this.error.set(this.resolveError(err)),
      });
      return;
    }

    const pid = this.invoicePublicId();
    if (!pid) {
      finalizeSave();
      return;
    }
    this.api.updateDraft(pid, payload).pipe(finalize(finalizeSave)).subscribe({
      next: () => afterSave(pid),
      error: (err) => this.error.set(this.resolveError(err)),
    });
  }

  private buildPayload(): SalesInvoiceDraftPayload {
    const v = this.form.getRawValue();
    const totals = this.totals();
    const isCash = this.settlementTerms() === SalesSettlementTerms.Cash;
    const paidAmount = isCash ? totals.netTotal : Number(v.paidAmount) || 0;
    return {
      branchPublicId: v.branchPublicId,
      warehousePublicId: v.warehousePublicId,
      customerPartnerPublicId: this.selectedCustomer()!.publicId,
      currencyPublicId: this.currencyPublicId(),
      costCenterPublicId: v.costCenterPublicId?.trim() || null,
      invoiceDate: this.isoDateTime(v.invoiceDate),
      dueDate: v.dueDate?.trim() ? this.isoDateTime(v.dueDate) : null,
      notesAr: v.notesAr?.trim() || null,
      notesEn: v.notesEn?.trim() || null,
      exchangeRate: v.exchangeRate,
      subTotal: totals.subTotal,
      discountType: null,
      discountValue: 0,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      extraAmount: totals.extraAmount,
      netTotal: totals.netTotal,
      paidAmount,
      isDelivery: v.isDelivery,
      deliveryDriverEmployeePublicId: v.isDelivery ? v.deliveryDriverEmployeePublicId?.trim() || null : null,
      salesPersonUserPublicId: v.salesPersonUserPublicId?.trim() || null,
      rowVersion: this.rowVersion(),
      lines: this.lines().map((l) => ({
        productPublicId: l.productPublicId,
        productVariantPublicId: l.productVariantPublicId,
        unitPublicId: l.unitPublicId,
        qty: l.qty,
        unitPrice: l.unitPrice,
        lineTotal: l.lineTotal,
        discountAmount: l.discountAmount,
        taxAmount: l.taxAmount,
        netLineTotal: l.netLineTotal,
        batchPublicId: l.batchPublicId,
        serialNumbers: l.serialNumbers.length ? l.serialNumbers : null,
        taxes:
          this.includeTax() && this.defaultTaxRate() && l.taxAmount > 0
            ? [
                {
                  taxRatePublicId: this.defaultTaxRate()!.publicId,
                  taxRateSnapshot: this.defaultTaxRate()!.rate,
                  taxAmount: l.taxAmount,
                },
              ]
            : undefined,
      })),
    };
  }

  private validateDueDate(): boolean {
    if (this.settlementTerms() !== SalesSettlementTerms.Credit) return true;
    if (this.remainingAmount() <= 0) return true;
    if (!this.form.controls.dueDate.value?.trim()) {
      this.error.set(this.i18n.translate('salesInvoiceForm.validationDueDateRequired'));
      return false;
    }
    return true;
  }

  private setupSearchStreams(): void {
    this.productSearchRequest
      .pipe(
        debounceTime(PRODUCT_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.apiProductHints.set([]);
            return EMPTY;
          }
          this.productCatalogLoading.set(true);
          return this.productsApi
            .listPaged({ pageNumber: 1, pageSize: 25, search: trimmed, includeInactive: false })
            .pipe(
              map((page) => (page.items ?? []).map((row) => toOpeningBalanceProductOption(row))),
              catchError(() => of([] as OpeningBalanceProductOption[])),
              finalize(() => this.productCatalogLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.apiProductHints.set(items));

    this.customerSearchRequest
      .pipe(
        debounceTime(CUSTOMER_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.customerOptions.set([]);
            return EMPTY;
          }
          this.customerSearchLoading.set(true);
          return this.partnersApi
            .listPaged({
              pageNumber: 1,
              pageSize: 25,
              search: trimmed,
              partnerType: PartnerType.Customer,
              includeInactive: false,
            })
            .pipe(
              map((page) => page.items ?? []),
              catchError(() => of([] as PartnerListItemDto[])),
              finalize(() => this.customerSearchLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.customerOptions.set(items));
  }

  private setupFormWatchers(): void {
    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => {
        this.branchId.set(branchId);
        this.form.patchValue({ warehousePublicId: '', deliveryDriverEmployeePublicId: '' }, { emitEvent: false });
        this.warehousePublicId.set('');
        this.loadWarehousesForBranch(branchId);
        this.loadDrivers(branchId);
        this.markDirty();
      });

    this.form.controls.warehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        this.warehousePublicId.set(id);
        this.markDirty();
      });

    this.form.controls.settlementTerms.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((terms) => this.onSettlementTermsChange(terms));

    this.form.controls.isDelivery.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((enabled) => {
        if (!enabled) {
          this.form.patchValue(
            { deliveryFee: 0, deliveryDriverEmployeePublicId: '' },
            { emitEvent: false },
          );
        }
        this.syncPaidAmount();
      });

    this.form.controls.deliveryFee.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncPaidAmount());

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.markDirty());
  }

  private loadLookups(): void {
    forkJoin({
      branches: this.branchesApi.listPaged({ pageNumber: 1, pageSize: 200 }).pipe(catchError(() => of({ items: [] }))),
      units: this.unitsApi.lookup().pipe(catchError(() => of([]))),
      currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([]))),
      taxRates: this.taxRatesApi
        .listPaged({ pageNumber: 1, pageSize: 100, includeInactive: false })
        .pipe(map((page) => page.items ?? []), catchError(() => of([]))),
      users: this.usersApi
        .listPaged({ pageNumber: 1, pageSize: 200, includeInactive: false })
        .pipe(catchError(() => of({ items: [] }))),
      catalog: this.loadProductCatalog(),
      costCenters: this.costCentersApi.lookup().pipe(catchError(() => of([] as CostCenterLookupDto[]))),
      banks: this.banksApi.lookup().pipe(catchError(() => of([] as BankAccountLedgerLookupDto[]))),
      wallets: this.walletsApi.lookup().pipe(catchError(() => of([] as ElectronicWalletLedgerLookupDto[]))),
      settings: this.orgApi.getLookup().pipe(
        map((orgs) => orgs[0]?.publicId ?? ''),
        switchMap((orgId) =>
          orgId
            ? this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)))
            : of(null),
        ),
      ),
    })
      .pipe(
        switchMap((partial) =>
          this.reportCurrency.prepareDocumentCurrencyContext(partial.currencies).pipe(
            map((ctx) => ({ ...partial, currencies: ctx.currencies, defaultCurrency: ctx.defaultCurrency })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ branches, units, currencies, taxRates, users, catalog, costCenters, defaultCurrency, banks, wallets, settings }) => {
        this.branches.set(branches.items ?? []);
        this.units.set(units);
        this.currencies.set(currencies);
        this.salesUsers.set(users.items ?? []);
        this.productOptions.set(catalog);
        this.costCenterOptions.set(costCenters);
        this.banks.set(banks);
        this.wallets.set(wallets);
        this.accountingSettings.set(settings);
        this.defaultTaxRate.set(resolveDefaultTaxRate(taxRates));
        if (this.isCreate() && defaultCurrency) {
          this.currencyPublicId.set(defaultCurrency.publicId);
          this.currencyCode.set(defaultCurrency.code);
        }
      });
  }

  private loadProductCatalog() {
    return forkJoin({
      lookup: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      list: this.productsApi
        .listPaged({ pageNumber: 1, pageSize: PRODUCT_CATALOG_PAGE_SIZE, includeInactive: false })
        .pipe(map((page) => page.items ?? []), catchError(() => of([]))),
    }).pipe(
      map(({ lookup, list }) => mergeLookupWithListBarcodes(lookup, list)),
      catchError(() => of([] as OpeningBalanceProductOption[])),
    );
  }

  private loadWarehousesForBranch(branchPublicId: string): void {
    if (!branchPublicId?.trim()) {
      this.warehouses.set([]);
      return;
    }
    this.warehousesApi
      .lookup({ branchPublicId, includeInactive: false })
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.warehouses.set(items));
  }

  private loadDrivers(branchPublicId: string): void {
    if (!branchPublicId?.trim()) {
      this.drivers.set([]);
      return;
    }
    this.employeesApi
      .lookup(branchPublicId)
      .pipe(catchError(() => of([] as EmployeeLookupItemDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.drivers.set(items));
  }

  private loadProductDetail(publicId: string, addAfterLoad = false): void {
    this.addingLine.set(true);
    this.productsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.addingLine.set(false)))
      .subscribe({
        next: (detail) => {
          this.selectedProductDetail.set(detail);
          const unitId = normalizeGuidString(detail.salesUnitPublicId || detail.baseUnitPublicId);
          this.lineDraft.patchValue({ productPublicId: detail.publicId, unitPublicId: unitId });
          if (detail.salePrice != null && detail.salePrice > 0) {
            this.draftUnitPrice.set(String(detail.salePrice));
            this.lineDraft.patchValue({ unitPrice: detail.salePrice });
          }
          if (detail.hasSerial) {
            this.draftQty.set('1');
          }
          if (addAfterLoad) {
            void this.tryAddLineFromDetail(detail);
          }
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private async tryAddLineFromDetail(detail: ProductDetailDto): Promise<void> {
    let qty = detail.hasSerial ? 1 : Number(this.draftQty());
    const unitPrice = Number(this.draftUnitPrice());
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      this.error.set(this.i18n.translate('salesInvoiceForm.lineDraftInvalid'));
      return;
    }

    if (detail.hasSerial || detail.hasBatch) {
      this.clearTrackingEditState();
      this.pendingTrackingQty.set(qty);
      this.pendingTrackingPrice.set(unitPrice);
      this.trackingProduct.set({
        publicId: detail.publicId,
        code: detail.code,
        nameAr: detail.nameAr,
        nameEn: detail.nameEn,
        hasSerial: detail.hasSerial,
        hasBatch: detail.hasBatch,
        hasExpiry: detail.hasExpiry,
        trackInventory: detail.trackInventory,
      });
      this.trackingModalOpen.set(true);
      return;
    }

    if (detail.trackInventory) {
      const capped = await this.applyStockCap(
        qty,
        detail.publicId,
        null,
        normalizeGuidString(detail.salesUnitPublicId || detail.baseUnitPublicId),
      );
      if (capped === null) return;
      qty = capped;
    }

    this.pushLineFromProduct(detail, qty, unitPrice, null, null, []);
    this.resetLineDraft();  }

  private async applyLineQty(line: DraftLine, requestedQty: number): Promise<void> {
    if (!line.trackInventory) {
      this.updateLine(line.id, { qty: requestedQty });      return;
    }
    const capped = await this.applyStockCap(
      requestedQty,
      line.productPublicId,
      line.productVariantPublicId,
      line.unitPublicId,
      line.id,
    );
    if (capped === null) return;
    this.updateLine(line.id, { qty: capped });
  }

  private async applyStockCap(
    requestedQty: number,
    productPublicId: string,
    productVariantPublicId: string | null,
    unitPublicId: string,
    excludeLineId?: string,
  ): Promise<number | null> {
    const max = await this.resolveMaxQtyForLine(
      productPublicId,
      productVariantPublicId,
      unitPublicId,
      excludeLineId,
    );
    if (max === null) {
      return requestedQty;
    }
    if (max <= 0) {
      this.error.set(this.i18n.translate('salesPos.errors.noStockAvailable'));
      return null;
    }
    if (requestedQty > max) {
      this.error.set(this.i18n.translate('salesPos.errors.qtyCappedToAvailable', { available: max }));
      return max;
    }    return requestedQty;
  }

  private async resolveMaxQtyForLine(
    productPublicId: string,
    productVariantPublicId: string | null,
    unitPublicId: string,
    excludeLineId?: string,
  ): Promise<number | null> {
    const warehouseId = this.warehousePublicId();
    if (!warehouseId) {
      this.error.set(this.i18n.translate('salesInvoiceForm.needBranchWarehouse'));
      return null;
    }
    try {
      const dto = await firstValueFrom(
        this.posApi.getLineAvailableQty(
          warehouseId,
          productPublicId,
          unitPublicId,
          productVariantPublicId,
        ),
      );
      if (!dto.trackInventory) return null;
      const used = this.invoiceQtyForProduct(productPublicId, productVariantPublicId, unitPublicId, excludeLineId);
      return Math.max(0, dto.availableQtyInUnit - used);
    } catch (err) {
      this.error.set(this.resolveError(err));
      return null;
    }
  }

  private invoiceQtyForProduct(
    productPublicId: string,
    productVariantPublicId: string | null,
    unitPublicId: string,
    excludeLineId?: string,
  ): number {
    return this.lines()
      .filter(
        (l) =>
          l.id !== excludeLineId &&
          l.productPublicId === productPublicId &&
          (l.productVariantPublicId ?? null) === productVariantPublicId &&
          l.unitPublicId === unitPublicId,
      )
      .reduce((sum, l) => sum + l.qty, 0);
  }

  private loadInvoice(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (detail) => {
          if (detail.status !== DocumentStatus.Draft) {
            void this.router.navigate(['/app/sales/invoices', publicId]);
            return;
          }
          this.applyDetail(detail);
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private applyDetail(detail: SalesInvoiceDetailDto): void {
    this.invoicePublicId.set(detail.publicId);
    this.documentNo.set(detail.documentNo);
    this.rowVersion.set(detail.rowVersion ?? null);
    this.isCreate.set(false);
    this.currencyPublicId.set(detail.currencyPublicId);
    this.currencyCode.set(detail.currencyCode);
    this.branchId.set(detail.branchPublicId);
    this.warehousePublicId.set(detail.warehousePublicId);
    this.loadWarehousesForBranch(detail.branchPublicId);
    this.loadDrivers(detail.branchPublicId);
    this.includeTax.set(detail.taxAmount > 0);

    const terms = inferSettlementTerms(detail);
    this.settlementTerms.set(terms);

    this.selectedCustomer.set({
      publicId: detail.customerPartnerPublicId,
      code: '',
      partnerType: PartnerType.Customer,
      nameAr: detail.customerNameAr,
      nameEn: detail.customerNameEn,
      countryPublicId: null,
      openingBalance: 0,
      openingBalanceType: 1,
      isActive: true,
    });
    this.customerSearch.set(this.i18n.lang() === 'en' ? detail.customerNameEn : detail.customerNameAr);

    this.form.patchValue({
      branchPublicId: detail.branchPublicId,
      warehousePublicId: detail.warehousePublicId,
      invoiceDate: detail.invoiceDate.slice(0, 10),
      dueDate: detail.dueDate?.slice(0, 10) ?? '',
      exchangeRate: detail.exchangeRate,
      settlementTerms: terms,
      paidAmount: detail.paidAmount,
      isDelivery: detail.isDelivery,
      deliveryFee: detail.extraAmount,
      deliveryDriverEmployeePublicId: detail.deliveryDriverEmployeePublicId ?? '',
      costCenterPublicId: detail.costCenterPublicId ?? '',
      notesAr: detail.notesAr ?? '',
      notesEn: detail.notesEn ?? '',
    });

    const loadedLines = detail.lines.map((line) => ({
      id: line.publicId,
      productPublicId: line.productPublicId,
      productCode: line.productCode,
      productNameAr: line.productNameAr,
      productNameEn: line.productNameEn,
      productVariantPublicId: line.productVariantPublicId ?? null,
      unitPublicId: line.unitPublicId,
      unitNameAr: line.unitNameAr,
      unitNameEn: line.unitNameEn,
      qty: line.qty,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
      discountAmount: line.discountAmount,
      taxAmount: line.taxAmount,
      netLineTotal: line.netLineTotal,
      batchPublicId: line.batchPublicId ?? null,
      batchNo: line.batchNo ?? null,
      serialNumbers: line.serialNumbers ?? [],
      hasSerial: (line.serialNumbers?.length ?? 0) > 0,
      hasBatch: Boolean(line.batchPublicId || line.batchNo),
      trackInventory: true,
    }));

    this.lines.set(loadedLines);
    const verified: Record<string, boolean> = {};
    for (const l of loadedLines) {
      verified[l.id] = !l.hasSerial || l.serialNumbers.filter(Boolean).length > 0;
    }
    this.serialLineVerified.set(verified);
    this.attachments.set(mapAttachmentsFromDetail(detail.attachments ?? []));
    this.syncDueDateState();
    this.isDirty.set(false);
  }

  private reloadAttachments(publicId: string): void {
    this.api
      .getByPublicId(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.attachments.set(mapAttachmentsFromDetail(detail.attachments ?? [])),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private recalcAllLines(): void {
    const rate = this.effectiveTaxRatePercent();
    this.lines.update((rows) =>
      rows.map((line) => ({
        ...line,
        ...calcSalesLineAmounts(line.qty, line.unitPrice, 0, rate),
      })),
    );
  }

  private syncPaidAmount(): void {
    if (this.settlementTerms() === SalesSettlementTerms.Cash) {
      this.form.controls.paidAmount.setValue(this.totals().netTotal, { emitEvent: false });
    }
  }

  private syncDueDateState(): void {
    const ctrl = this.form.controls.dueDate;
    if (this.isCashSettlement()) {
      ctrl.disable({ emitEvent: false });
    } else {
      ctrl.enable({ emitEvent: false });
    }
  }

  private resetLineDraft(): void {
    this.lineDraft.reset({ productPublicId: '', unitPublicId: '', qty: 1, unitPrice: 0 });
    this.productSearch.set('');
    this.productId.set('');
    this.selectedProductDetail.set(null);
    this.draftQty.set('1');
    this.draftUnitPrice.set('0');
  }

  private markDirty(): void {
    this.isDirty.set(true);
  }

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private isoDateTime(dateOnly: string): string {
    return `${dateOnly}T12:00:00Z`;
  }

  private resolveError(err: unknown): string {
    return resolveSalesInvoiceError(err, this.i18n, 'salesInvoiceForm.actionFailed');
  }
}
