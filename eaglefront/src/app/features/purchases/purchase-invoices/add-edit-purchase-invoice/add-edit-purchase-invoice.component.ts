import { createToastSuccessSignal, createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpClient } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators, type AbstractControl } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  debounceTime,
  finalize,
  forkJoin,
  map,
  of,
  startWith,
  switchMap,
  tap,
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
import { CostCentersService } from '../../../../core/accounting/cost-centers.service';
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { TaxRatesService } from '../../../../core/tax-rates/tax-rates.service';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import type { CostCenterLookupDto } from '../../../../core/models/cost-center.model';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { SafeListItemDto } from '../../../../core/models/safe.model';
import type { PartnerListItemDto } from '../../../../core/models/partner.model';
import { PartnerType } from '../../../../core/models/partner.model';
import type { ProductDetailDto, ProductListItemDto } from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import {
  DocumentStatus,
  LandedCostAllocationMethod,
  PurchaseExtraCostType,
  PurchaseInvoicePaymentMethod,
  PurchaseSettlementTerms,
  type LandedCostAllocationMethodValue,
  type PurchaseExtraCostTypeValue,
  type PurchaseInvoiceDetailDto,
  type PurchaseInvoiceDraftPayload,
  type PurchaseInvoiceExtraCostInput,
  type PurchaseInvoicePaymentMethodValue,
  type PurchaseSettlementTermsValue,
} from '../../../../core/purchases/purchase-invoice.model';
import {
  authHasPurchaseInvoiceApprovePermission,
  authHasPurchaseInvoiceCreatePermission,
  authHasPurchaseInvoiceEditPermission,
} from '../../../../core/purchases/purchase-invoice-permissions';
import { resolvePurchaseInvoiceError } from '../../../../core/purchases/purchase-invoice-error.util';
import { PurchaseInvoicesService } from '../../../../core/purchases/purchase-invoices.service';
import {
  DocumentStatus as PoDocumentStatus,
  type PurchaseOrderDetailDto,
  type PurchaseOrderListItemDto,
} from '../../../../core/purchases/purchase-order.model';
import { PurchaseOrdersService } from '../../../../core/purchases/purchase-orders.service';
import {
  filterOpeningBalanceProducts,
  mergeLookupWithListBarcodes,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import { SafesService } from '../../../../core/treasury/safes.service';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../../core/treasury/electronic-wallets-lookup.service';
import { AccountingSettingsService } from '../../../../core/accounting/accounting-settings.service';
import { OrganizationService } from '../../../../core/organizations/organization.service';
import {
  resolveDefaultBankPublicId,
  resolveDefaultWalletPublicId,
  usesWalletPayment,
} from '../../../../core/treasury/payment-method.util';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';
import type {
  BankAccountLedgerLookupDto,
  ElectronicWalletLedgerLookupDto,
  SafeLedgerLookupDto,
} from '../../../../core/models/ledger-dimension.model';
import { InventorySerialsService } from '../../../../core/inventory/inventory-serials.service';
import { InventorySerialStatus } from '../../../../core/inventory/inventory-serial.model';
import { hasDuplicateSerialNumbers } from '../../../../core/util/parse-serial-numbers';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { ReportCurrencyService } from '../../../accounting-reports/report-currency.service';
import {
  calcDocumentTotals,
  calcPurchaseOrderLineAmounts,
  resolveDefaultTaxRate,
  roundMoney,
  type PurchaseOrderDefaultTaxRate,
} from '../purchase-invoice.util';
import { expandPurchaseOrderLineToDraftRows } from '../purchase-invoice-po.util';

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const SUPPLIER_SEARCH_DEBOUNCE_MS = 300;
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
  unitCost: number;
  discountAmount: number;
  lineTotal: number;
  taxAmount: number;
  netLineTotal: number;
  hasBatch: boolean;
  batchNo: string | null;
  productionDate: string | null;
  expiryDate: string | null;
  hasSerial: boolean;
  serialNo: string | null;
}

interface ProductUnitHint {
  unitId: string;
  nameAr: string;
  nameEn: string;
  code: string;
}

function newLocalLineId(): string {
  return `local-${crypto.randomUUID()}`;
}

@Component({
  selector: 'app-add-edit-purchase-invoice',
  imports: [
    ReactiveFormsModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    DecimalPipe,
    FormFieldFooterComponent,
    DocumentAttachmentsSectionComponent,
  ],
  templateUrl: './add-edit-purchase-invoice.component.html',
  styleUrls: [
    '../../../inventory/inventory-transfers/_inventory-document-form.scss',
    '../../../inventory/inventory-transfers/add-edit-inventory-transfer/add-edit-inventory-transfer.component.scss',
    './add-edit-purchase-invoice.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditPurchaseInvoiceComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild('productSearchInput') private productSearchInput?: ElementRef<HTMLInputElement>;

  protected readonly PurchaseSettlementTerms = PurchaseSettlementTerms;
  protected readonly PurchaseInvoicePaymentMethod = PurchaseInvoicePaymentMethod;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseInvoicesService);
  private readonly purchaseOrdersApi = inject(PurchaseOrdersService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly taxRatesApi = inject(TaxRatesService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly safesBalanceApi = inject(SafesService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);
  private readonly http = inject(HttpClient);
  private readonly serialsApi = inject(InventorySerialsService);

  private readonly productSearchRequest = new Subject<string>();
  private readonly supplierSearchRequest = new Subject<string>();
  private readonly safesLookupRequest = new Subject<string | undefined>();

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly posting = signal(false);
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
  private readonly productUnits = signal<Map<string, ProductUnitHint>>(new Map());
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly safesWithBalance = signal<SafeListItemDto[]>([]);
  protected readonly safesLoading = signal(false);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);
  protected readonly currencyPublicId = signal('');
  protected readonly currencyCode = signal('');
  protected readonly includeTax = signal(false);
  protected readonly defaultTaxRate = signal<PurchaseOrderDefaultTaxRate | null>(null);

  protected readonly productSearch = signal('');
  protected readonly productId = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productCatalogLoading = signal(false);
  protected readonly selectedProductDetail = signal<ProductDetailDto | null>(null);

  protected readonly supplierSearch = signal('');
  protected readonly supplierPickerOpen = signal(false);
  protected readonly supplierOptions = signal<PartnerListItemDto[]>([]);
  protected readonly supplierSearchLoading = signal(false);
  protected readonly selectedSupplier = signal<PartnerListItemDto | null>(null);

  protected readonly linkedPurchaseOrderPublicId = signal<string | null>(null);
  protected readonly linkedPurchaseOrderDocumentNo = signal('');
  protected readonly eligiblePurchaseOrders = signal<PurchaseOrderListItemDto[]>([]);
  protected readonly loadingPurchaseOrder = signal(false);
  private skipPurchaseOrderLoad = false;

  protected readonly branchId = signal('');
  protected readonly warehousePublicId = signal('');
  protected readonly showFieldErrors = signal(false);
  private readonly isDirty = signal(false);

  protected readonly draftQty = signal('1');
  protected readonly draftUnitCost = signal('0');
  protected readonly draftDiscount = signal('0');
  protected readonly draftBatchNo = signal('');
  protected readonly draftProductionDate = signal('');
  protected readonly draftExpiryDate = signal('');

  protected readonly effectiveTaxRatePercent = computed(() =>
    this.includeTax() ? (this.defaultTaxRate()?.rate ?? 0) : 0,
  );

  protected readonly hasUnsavedChanges = computed(() => this.isDirty());
  protected readonly canUploadAttachments = computed(() => Boolean(this.invoicePublicId() && !this.isCreate()));
  protected readonly canPostInvoice = computed(() => authHasPurchaseInvoiceApprovePermission(this.auth));
  protected readonly settlementTerms = signal<PurchaseSettlementTermsValue>(PurchaseSettlementTerms.Cash);
  protected readonly paymentMethod = signal<PurchaseInvoicePaymentMethodValue>(
    PurchaseInvoicePaymentMethod.Cash,
  );

  protected readonly form = this.fb.nonNullable.group({
    purchaseOrderPublicId: [''],
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    invoiceDate: [this.todayIso(), Validators.required],
    dueDate: [''],
    supplierInvoiceNo: [''],
    settlementTerms: [PurchaseSettlementTerms.Cash as PurchaseSettlementTermsValue, Validators.required],
    paidAmount: [0, [Validators.min(0)]],
    paymentMethod: [PurchaseInvoicePaymentMethod.Cash as PurchaseInvoicePaymentMethodValue, Validators.required],
    paymentSafePublicId: [''],
    paymentBankAccountPublicId: [''],
    paymentElectronicWalletPublicId: [''],
    paymentInstrumentNo: [''],
    exchangeRate: [1, [Validators.required, Validators.min(0.0001)]],
    currencyPublicId: [''],
    costCenterPublicId: [''],
    notesAr: [''],
    notesEn: [''],
  });

  protected readonly paidAmount = toSignal(
    this.form.controls.paidAmount.valueChanges.pipe(startWith(this.form.controls.paidAmount.value)),
    { initialValue: 0 },
  );
  protected readonly isCashSettlement = computed(
    () => this.settlementTerms() === PurchaseSettlementTerms.Cash,
  );
  protected readonly showPaymentSection = computed(() => true);
  protected readonly requiresPaymentInstrument = computed(() => {
    if (this.isCashSettlement()) {
      return true;
    }
    return (Number(this.paidAmount()) || 0) > 0.0001;
  });
  protected readonly usesSafePayment = computed(
    () => this.paymentMethod() === PurchaseInvoicePaymentMethod.Cash,
  );
  protected readonly usesBankPayment = computed(() => {
    const method = this.paymentMethod();
    return (
      method === PurchaseInvoicePaymentMethod.Card ||
      method === PurchaseInvoicePaymentMethod.Instapay
    );
  });
  protected readonly usesChequePayment = computed(
    () => this.paymentMethod() === PurchaseInvoicePaymentMethod.Cheque,
  );
  protected readonly usesWalletPayment = computed(() => usesWalletPayment(this.paymentMethod()));
  protected readonly requiresBatchOnDraft = computed(() => this.selectedProductDetail()?.hasBatch === true);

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

  protected readonly filteredSupplierSuggestions = computed(() => this.supplierOptions().slice(0, 20));

  protected readonly canPickProducts = computed(
    () => Boolean(this.branchId().trim() && this.warehousePublicId().trim()),
  );

  protected readonly extraCosts = signal<PurchaseInvoiceExtraCostInput[]>([]);
  protected readonly landedCostAllocationMethod = signal<LandedCostAllocationMethodValue>(
    LandedCostAllocationMethod.ByCost,
  );
  protected readonly allocationPreviewLines = signal<
    { lineIndex: number; allocatedLandedCost: number; lineExVat: number }[]
  >([]);
  protected readonly LandedCostAllocationMethod = LandedCostAllocationMethod;
  protected readonly PurchaseExtraCostType = PurchaseExtraCostType;

  protected readonly extraAmountTotal = computed(() =>
    roundMoney(this.extraCosts().reduce((s, c) => s + (Number(c.amount) || 0), 0)),
  );

  protected readonly totals = computed(() => {
    const base = calcDocumentTotals(this.lines());
    const extraAmount = this.extraAmountTotal();
    return {
      ...base,
      extraAmount,
      netTotal: roundMoney(base.netTotal + extraAmount),
    };
  });
  protected readonly remainingAmount = computed(() =>
    roundMoney(Math.max(0, this.totals().netTotal - (Number(this.paidAmount()) || 0))),
  );
  protected readonly allocatedLandedTotal = computed(() =>
    roundMoney(this.allocationPreviewLines().reduce((s, l) => s + l.allocatedLandedCost, 0)),
  );
  protected readonly allocationIsValid = computed(() => {
    const capitalizable = this.extraCosts()
      .filter((c) => c.isCapitalizable)
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    if (capitalizable <= 0) return true;
    return Math.abs(this.allocatedLandedTotal() - capitalizable) <= 0.01;
  });

  protected readonly totalItems = computed(() => this.lines().length);
  protected readonly hasBatchLines = computed(() => this.lines().some((l) => l.hasBatch));
  protected readonly hasSerialLines = computed(() => this.lines().some((l) => l.hasSerial));
  protected readonly isLinkedToPurchaseOrder = computed(() =>
    Boolean(this.linkedPurchaseOrderPublicId()?.trim()),
  );

  protected readonly draftUnitLabel = computed(() => {
    const detail = this.selectedProductDetail();
    if (!detail) {
      return '—';
    }
    const productId = this.normalizeUnitId(detail.publicId);
    const cached = this.productUnits().get(productId);
    if (cached) {
      const name = this.i18n.lang() === 'en' ? cached.nameEn : cached.nameAr;
      if (name?.trim()) {
        return name.trim();
      }
    }
    const unitId = this.resolveProductUnitId(detail);
    const unit = this.findUnit(unitId);
    if (unit) {
      return this.i18n.lang() === 'en' ? unit.nameEn : unit.nameAr;
    }
    return '—';
  });

  protected readonly lineDraft = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    unitPublicId: ['', Validators.required],
    qty: [1, [Validators.required, Validators.min(0.0001)]],
    unitCost: [0, [Validators.required, Validators.min(0)]],
    discountAmount: [0, [Validators.min(0)]],
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseInvoiceForm.noPermission'), 'add-edit-purchase-invoice-perm-0');
      }
      if (!this.allocationIsValid()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseInvoiceForm.allocationMismatch'), 'add-edit-purchase-invoice-perm-1');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.invoicePublicId.set(pid && !isNew ? pid : null);

    this.loadLookups();
    this.setupSearchStreams();
    this.setupFormWatchers();
    this.setupSafesLookupEffect();
    this.syncFieldDisabledStates();

    if (pid && !isNew) {
      this.loadInvoice(pid);
    } else {
      this.loading.set(false);
    }
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasPurchaseInvoiceCreatePermission(this.auth)
      : authHasPurchaseInvoiceEditPermission(this.auth);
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

  protected costCenterLabel(c: CostCenterLookupDto): string {
    const name = this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
    return c.code ? `${name} (${c.code})` : name;
  }

  protected resolvedCurrencyLabel(): string {
    const match = this.findCurrencyByPublicId(this.currencyPublicId());
    if (match) {
      return this.currencyLabel(match);
    }
    const code =
      this.currencyCode().trim() ||
      this.reportCurrency.defaultCurrencyCode()?.trim() ||
      '';
    return code ? this.reportCurrency.currencyLabel(code, this.i18n.lang()) : '—';
  }

  protected resolvedBranchLabel(): string {
    const raw = this.form.getRawValue().branchPublicId?.trim() || this.branchId().trim();
    if (!raw) {
      return '—';
    }
    const normalized = normalizeGuidString(raw);
    const branch = this.branches().find(
      (b) => b.publicId === raw || normalizeGuidString(b.publicId) === normalized,
    );
    return branch ? this.branchLabel(branch) : '—';
  }

  protected resolvedWarehouseLabel(): string {
    const raw =
      this.form.getRawValue().warehousePublicId?.trim() || this.warehousePublicId().trim();
    if (!raw) {
      return '—';
    }
    const normalized = normalizeGuidString(raw);
    const warehouse = this.warehouses().find(
      (w) => w.publicId === raw || normalizeGuidString(w.publicId) === normalized,
    );
    return warehouse ? this.warehouseLabel(warehouse) : '—';
  }

  protected resolvedInvoiceDateLabel(): string {
    return this.form.getRawValue().invoiceDate?.trim() || '—';
  }

  protected resolvedExchangeRateLabel(): string {
    const rate = this.form.getRawValue().exchangeRate;
    return Number.isFinite(rate) ? String(rate) : '—';
  }

  protected safeLabel(s: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? s.nameEn || s.nameAr : s.nameAr || s.nameEn;
    const balanceRow = this.safesWithBalance().find(
      (row) => this.normalizeUnitId(row.publicId) === this.normalizeUnitId(s.publicId),
    );
    if (balanceRow) {
      const balance = balanceRow.currentBalance.toLocaleString(this.i18n.lang() === 'en' ? 'en' : 'ar', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const currency = balanceRow.currencyCode?.trim() || this.currencyCode();
      return `${s.code} — ${name} (${balance} ${currency})`;
    }
    return `${s.code} — ${name}`;
  }

  protected bankLabel(b: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
    return `${b.code} — ${name}`;
  }

  protected walletLabel(w: ElectronicWalletLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn || w.nameAr : w.nameAr || w.nameEn;
    return `${w.code} — ${name}`;
  }

  protected defaultTaxLabel(): string {
    const tax = this.defaultTaxRate();
    if (!tax) return '—';
    return this.i18n.lang() === 'en' ? tax.nameEn : tax.nameAr;
  }

  protected productOptionLabel(p: OpeningBalanceProductOption): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected supplierOptionLabel(p: PartnerListItemDto): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected purchaseOrderOptionLabel(po: PurchaseOrderListItemDto): string {
    const supplier = this.i18n.lang() === 'en' ? po.supplierNameEn : po.supplierNameAr;
    return `${po.documentNo} — ${supplier}`;
  }

  protected lineProductName(line: DraftLine): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitLabel(line: DraftLine): string {
    const cached = this.productUnits().get(this.normalizeUnitId(line.productPublicId));
    if (cached) {
      const name = this.i18n.lang() === 'en' ? cached.nameEn : cached.nameAr;
      if (name?.trim()) {
        return name.trim();
      }
    }
    const unit = this.findUnit(line.unitPublicId);
    if (unit) {
      return this.i18n.lang() === 'en' ? unit.nameEn : unit.nameAr;
    }
    const fromLine = this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
    if (fromLine?.trim()) {
      return fromLine.trim();
    }
    const names = this.resolveUnitNames(line.unitPublicId, line.productPublicId);
    return this.i18n.lang() === 'en' ? names.nameEn : names.nameAr;
  }

  protected cancel(): void {
    void this.router.navigate(['/app/purchases/invoices']);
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

  protected saveDraft(): void {
    this.persistDraft(false);
  }

  protected saveAndPost(): void {
    if (!this.validatePaidAmountForPost()) {
      return;
    }
    if (!this.validatePaymentForPost()) {
      return;
    }
    if (!this.validateTreasuryBalanceForPost()) {
      return;
    }
    this.persistDraft(true);
  }

  protected onPaymentMethodChange(method: PurchaseInvoicePaymentMethodValue): void {
    this.paymentMethod.set(method);
    const defaultBank = resolveDefaultBankPublicId(method, this.accountingSettings());
    const defaultWallet = resolveDefaultWalletPublicId(method, this.accountingSettings());
    this.form.patchValue(
      {
        paymentMethod: method,
        paymentSafePublicId: '',
        paymentBankAccountPublicId: defaultBank ?? '',
        paymentElectronicWalletPublicId: defaultWallet ?? '',
        paymentInstrumentNo: '',
      },
      { emitEvent: false },
    );
    if (method === PurchaseInvoicePaymentMethod.Cash) {
      this.refreshSafesLookup();
    }
    this.markDirty();
  }

  protected onSettlementTermsChange(terms: PurchaseSettlementTermsValue): void {
    this.settlementTerms.set(terms);
    if (terms === PurchaseSettlementTerms.Credit) {
      this.form.patchValue(
        {
          settlementTerms: terms,
          paidAmount: 0,
          paymentSafePublicId: '',
          paymentBankAccountPublicId: '',
          paymentElectronicWalletPublicId: '',
          paymentInstrumentNo: '',
        },
        { emitEvent: false },
      );
      this.form.controls.paidAmount.setValue(0);
      this.refreshSafesLookup();
    } else {
      this.form.patchValue({ settlementTerms: terms }, { emitEvent: false });
      this.refreshSafesLookup();
    }
    this.syncPaidAmountForSettlement();
    this.syncDueDateDisabledState();
    this.markDirty();
  }

  protected onIncludeTaxChange(enabled: boolean): void {
    this.includeTax.set(enabled);
    this.recalcAllLines();
    this.markDirty();
  }

  protected onPaidAmountInput(value: string): void {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return;
    this.form.controls.paidAmount.setValue(n);
    if (
      !this.isCashSettlement() &&
      n > 0.0001 &&
      this.paymentMethod() === PurchaseInvoicePaymentMethod.Cash
    ) {
      this.refreshSafesLookup();
    }
    this.markDirty();
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productId.set('');
    this.lineDraft.patchValue({ productPublicId: '' });
    this.selectedProductDetail.set(null);
    this.clearControlError(this.lineDraft.controls.productPublicId, 'required');
    this.productPickerOpen.set(value.trim().length > 0);
    if (!value.trim()) this.apiProductHints.set([]);
    this.productSearchRequest.next(value);
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.lineDraft.patchValue({ productPublicId: p.publicId, unitPublicId: '' });
    this.selectedProductDetail.set(null);
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.loadProductDetail(p.publicId);
  }

  protected onSupplierSearchInput(value: string): void {
    this.supplierSearch.set(value);
    this.supplierPickerOpen.set(true);
    this.supplierSearchRequest.next(value);
  }

  protected selectSupplier(p: PartnerListItemDto): void {
    this.selectedSupplier.set(p);
    this.supplierSearch.set(this.supplierOptionLabel(p));
    this.supplierPickerOpen.set(false);
    this.markDirty();
  }

  protected clearSupplier(): void {
    this.selectedSupplier.set(null);
    this.supplierSearch.set('');
    this.markDirty();
  }

  protected onDraftQtyInput(value: string): void {
    this.draftQty.set(value);
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) {
      this.lineDraft.patchValue({ qty: n }, { emitEvent: false });
    }
  }

  protected onDraftUnitCostInput(value: string): void {
    this.draftUnitCost.set(value);
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) {
      this.lineDraft.patchValue({ unitCost: n }, { emitEvent: false });
    }
  }

  protected onDraftDiscountInput(value: string): void {
    this.draftDiscount.set(value);
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) {
      this.lineDraft.patchValue({ discountAmount: n }, { emitEvent: false });
    }
  }

  protected onLineQtyBlur(line: DraftLine, raw: string): void {
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) return;
    this.updateLine(line.id, { qty });
  }

  protected onLineUnitCostBlur(line: DraftLine, raw: string): void {
    const unitCost = Number(raw);
    if (!Number.isFinite(unitCost) || unitCost < 0) return;
    this.updateLine(line.id, { unitCost });
  }

  protected onLineDiscountBlur(line: DraftLine, raw: string): void {
    const discountAmount = Number(raw);
    if (!Number.isFinite(discountAmount) || discountAmount < 0) return;
    this.updateLine(line.id, { discountAmount });
  }

  protected onLineBatchNoBlur(line: DraftLine, raw: string): void {
    this.updateLine(line.id, { batchNo: raw.trim() || null });
  }

  protected onLineProductionDateBlur(line: DraftLine, raw: string): void {
    this.updateLine(line.id, { productionDate: raw.trim() || null });
  }

  protected onLineExpiryDateBlur(line: DraftLine, raw: string): void {
    this.updateLine(line.id, { expiryDate: raw.trim() || null });
  }

  protected onLineSerialBlur(line: DraftLine, raw: string): void {
    this.updateLine(line.id, { serialNo: raw.trim() || null });
  }

  protected removeLine(line: DraftLine): void {
    this.markDirty();
    this.lines.update((rows) => rows.filter((l) => l.id !== line.id));
    this.syncPaidAmountForSettlement();
  }

  protected addLine(): void {
    if (!this.canPickProducts()) {
      this.revealFieldErrors();
      this.form.markAllAsTouched();
      return;
    }
    this.addingLine.set(true);
    this.lineDraft.markAllAsTouched();
    this.revealFieldErrors();

    const detail = this.selectedProductDetail();
    if (!detail || !this.productId().trim()) {
      this.setControlError(this.lineDraft.controls.productPublicId, 'required');
      this.addingLine.set(false);
      return;
    }

    const qty = Number(this.draftQty());
    const unitCost = Number(this.draftUnitCost());
    const discountAmount = Number(this.draftDiscount()) || 0;
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
      this.addingLine.set(false);
      return;
    }

    let batchNo: string | null = null;
    let productionDate: string | null = null;
    let expiryDate: string | null = null;
    if (detail.hasBatch) {
      batchNo = this.draftBatchNo().trim() || null;
      if (!batchNo) {
        this.error.set(this.i18n.translate('purchaseInvoiceForm.validationBatchRequired'));
        this.addingLine.set(false);
        return;
      }
      productionDate = this.draftProductionDate().trim() || null;
      expiryDate = this.draftExpiryDate().trim() || null;
    }

    const unitId = this.resolveProductUnitId(detail);
    if (!unitId) {
      this.error.set(this.i18n.translate('purchaseInvoiceForm.selectUnit'));
      this.addingLine.set(false);
      return;
    }
    this.mergeProductUnitFromDetail(detail);
    const unitNames = this.resolveUnitNames(unitId, detail.publicId);
    const rate = this.effectiveTaxRatePercent();

    if (detail.hasSerial) {
      const rowCount = Math.max(1, Math.floor(qty));
      const discountPerRow = roundMoney(discountAmount / rowCount);
      const newRows: DraftLine[] = [];
      for (let i = 0; i < rowCount; i += 1) {
        const isLast = i === rowCount - 1;
        const rowDiscount = isLast
          ? roundMoney(discountAmount - discountPerRow * (rowCount - 1))
          : discountPerRow;
        const amounts = calcPurchaseOrderLineAmounts(1, unitCost, rowDiscount, rate);
        newRows.push({
          id: newLocalLineId(),
          productPublicId: detail.publicId,
          productCode: detail.code,
          productNameAr: detail.nameAr,
          productNameEn: detail.nameEn,
          productVariantPublicId: null,
          unitPublicId: unitId,
          unitNameAr: unitNames.nameAr,
          unitNameEn: unitNames.nameEn,
          qty: 1,
          unitCost,
          discountAmount: rowDiscount,
          ...amounts,
          hasBatch: detail.hasBatch,
          batchNo,
          productionDate,
          expiryDate,
          hasSerial: true,
          serialNo: null,
        });
      }
      this.lines.update((rows) => [...rows, ...newRows]);
      this.markDirty();
      this.syncPaidAmountForSettlement();
      this.resetLineDraft();
      this.addingLine.set(false);
      return;
    }

    const amounts = calcPurchaseOrderLineAmounts(
      qty,
      unitCost,
      discountAmount,
      rate,
    );

    const line: DraftLine = {
      id: newLocalLineId(),
      productPublicId: detail.publicId,
      productCode: detail.code,
      productNameAr: detail.nameAr,
      productNameEn: detail.nameEn,
      productVariantPublicId: null,
      unitPublicId: unitId,
      unitNameAr: unitNames.nameAr,
      unitNameEn: unitNames.nameEn,
      qty,
      unitCost,
      discountAmount,
      ...amounts,
      hasBatch: detail.hasBatch,
      batchNo,
      productionDate,
      expiryDate,
      hasSerial: false,
      serialNo: null,
    };

    this.lines.update((rows) => [...rows, line]);
    this.markDirty();
    this.syncPaidAmountForSettlement();
    this.resetLineDraft();
    this.addingLine.set(false);
  }

  protected onProductSearchBlur(): void {
    queueMicrotask(() => this.productPickerOpen.set(false));
  }

  protected normalizeUnitId(id: string | null | undefined): string {
    return normalizeGuidString(id ?? '');
  }

  private resolveProductUnitId(detail: ProductDetailDto): string {
    return (
      this.normalizeUnitId(detail.purchaseUnitPublicId) ||
      this.normalizeUnitId(detail.baseUnitPublicId)
    );
  }

  private mergeProductBaseUnitsFromList(items: ProductListItemDto[]): void {
    if (items.length === 0) {
      return;
    }
    this.productUnits.update((map) => {
      const next = new Map(map);
      for (const item of items) {
        const productId = this.normalizeUnitId(item.publicId);
        const unitId = this.normalizeUnitId(item.baseUnitPublicId);
        if (!productId || !unitId || next.has(productId)) {
          continue;
        }
        next.set(productId, {
          unitId,
          nameAr: item.baseUnitNameAr?.trim() ?? '',
          nameEn: item.baseUnitNameEn?.trim() ?? '',
          code: item.baseUnitCode?.trim() ?? '',
        });
      }
      return next;
    });
  }

  private mergeProductUnitFromDetail(detail: ProductDetailDto): void {
    const productId = this.normalizeUnitId(detail.publicId);
    const unitId = this.resolveProductUnitId(detail);
    if (!productId || !unitId) {
      return;
    }
    const unit = this.findUnit(unitId);
    const existing = this.productUnits().get(productId);
    const sameUnit = existing && this.normalizeUnitId(existing.unitId) === unitId;
    const hint: ProductUnitHint = {
      unitId,
      nameAr: unit?.nameAr?.trim() || (sameUnit ? existing.nameAr : '') || '',
      nameEn: unit?.nameEn?.trim() || (sameUnit ? existing.nameEn : '') || '',
      code: unit?.code?.trim() || (sameUnit ? existing.code : '') || unitId.slice(0, 8),
    };
    this.productUnits.update((map) => new Map(map).set(productId, hint));
    this.ensureUnitInLookup(hint);
    if (!unit) {
      this.ensureUnitInLookupById(unitId, productId);
    }
  }

  private alignLineToProductUnit(line: DraftLine): DraftLine {
    const cached = this.productUnits().get(this.normalizeUnitId(line.productPublicId));
    if (!cached) {
      return line;
    }
    return {
      ...line,
      unitPublicId: cached.unitId,
      unitNameAr: cached.nameAr?.trim() || '—',
      unitNameEn: cached.nameEn?.trim() || '—',
    };
  }

  private enrichLinesWithProductUnits(lines: DraftLine[]): void {
    const productIds = [...new Set(lines.map((l) => l.productPublicId).filter(Boolean))];
    if (productIds.length === 0) {
      return;
    }
    forkJoin(
      productIds.map((pid) =>
        this.productsApi.getByPublicId(pid).pipe(catchError(() => of(null))),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((products) => {
        for (const product of products) {
          if (product) {
            this.mergeProductUnitFromDetail(product);
          }
        }
        this.lines.update((rows) => rows.map((line) => this.alignLineToProductUnit(line)));
      });
  }

  private ensureUnitInLookup(hint: ProductUnitHint): void {
    const unitId = this.normalizeUnitId(hint.unitId);
    if (!unitId || this.findUnit(unitId)) {
      return;
    }
    this.units.update((rows) => [
      ...rows,
      {
        publicId: unitId,
        code: hint.code || unitId.slice(0, 8),
        nameAr: hint.nameAr || '—',
        nameEn: hint.nameEn || '—',
        isActive: true,
      },
    ]);
  }

  private ensureUnitInLookupById(unitId: string, productPublicId: string): void {
    const normalized = this.normalizeUnitId(unitId);
    if (!normalized) {
      return;
    }
    if (this.findUnit(normalized)) {
      return;
    }
    const hint = this.productUnits().get(this.normalizeUnitId(productPublicId));
    if (hint && this.normalizeUnitId(hint.unitId) === normalized) {
      this.ensureUnitInLookup(hint);
      return;
    }
    this.unitsApi
      .getByPublicId(normalized)
      .pipe(catchError(() => of(null)))
      .subscribe((unit) => {
        if (!unit) {
          return;
        }
        this.ensureUnitInLookup({
          unitId: unit.publicId,
          nameAr: unit.nameAr,
          nameEn: unit.nameEn,
          code: unit.code,
        });
        const productId = this.normalizeUnitId(productPublicId);
        if (productId) {
          const unitId = this.normalizeUnitId(unit.publicId);
          this.productUnits.update((map) => {
            const next = new Map(map);
            const existing = next.get(productId);
            if (!existing || this.normalizeUnitId(existing.unitId) === unitId) {
              next.set(productId, {
                unitId,
                nameAr: unit.nameAr,
                nameEn: unit.nameEn,
                code: unit.code,
              });
            }
            return next;
          });
          this.lines.update((rows) => rows.map((line) => this.alignLineToProductUnit(line)));
        }
      });
  }

  private findUnit(unitId: string): UnitLookupItem | undefined {
    const normalized = this.normalizeUnitId(unitId);
    return this.units().find((u) => this.normalizeUnitId(u.publicId) === normalized);
  }

  private resolveUnitNames(
    unitId: string,
    productPublicId: string,
    unit?: UnitLookupItem,
  ): { nameAr: string; nameEn: string } {
    const resolved = unit ?? this.findUnit(unitId);
    if (resolved) {
      return { nameAr: resolved.nameAr, nameEn: resolved.nameEn };
    }
    const hint = this.productUnits().get(this.normalizeUnitId(productPublicId));
    if (hint && this.normalizeUnitId(hint.unitId) === this.normalizeUnitId(unitId)) {
      return { nameAr: hint.nameAr || '—', nameEn: hint.nameEn || '—' };
    }
    return { nameAr: '—', nameEn: '—' };
  }

  private seedUnitFromLine(
    line: Pick<DraftLine, 'productPublicId' | 'unitPublicId' | 'unitNameAr' | 'unitNameEn'>,
  ): void {
    const unitId = this.normalizeUnitId(line.unitPublicId);
    const productId = this.normalizeUnitId(line.productPublicId);
    if (!unitId) {
      return;
    }

    const nameAr = line.unitNameAr?.trim() ?? '';
    const nameEn = line.unitNameEn?.trim() ?? '';

    if (productId && (nameAr || nameEn)) {
      this.productUnits.update((map) => {
        const next = new Map(map);
        const existing = next.get(productId);
        if (!existing || this.normalizeUnitId(existing.unitId) === unitId) {
          next.set(productId, {
            unitId,
            nameAr: nameAr || existing?.nameAr || '',
            nameEn: nameEn || existing?.nameEn || '',
            code: existing?.code || unitId.slice(0, 8),
          });
        }
        return next;
      });
    }

    if (this.findUnit(unitId)) {
      return;
    }

    const hint = productId ? this.productUnits().get(productId) : undefined;
    if (hint && this.normalizeUnitId(hint.unitId) === unitId) {
      this.ensureUnitInLookup(hint);
      return;
    }

    if (nameAr || nameEn) {
      this.ensureUnitInLookup({
        unitId,
        nameAr: nameAr || '—',
        nameEn: nameEn || '—',
        code: unitId.slice(0, 8),
      });
      return;
    }

    if (productId) {
      this.ensureUnitInLookupById(unitId, productId);
    }
  }

  private persistDraft(thenPost: boolean): void {
    if (!this.canAccessPage()) return;
    if (!this.selectedSupplier()?.publicId) {
      this.error.set(this.i18n.translate('purchaseInvoiceForm.validationSupplierRequired'));
      return;
    }
    if (this.form.invalid) {
      this.revealFieldErrors();
      this.form.markAllAsTouched();
      return;
    }
    if (!this.validateCreditDueDate()) return;
    if (!this.validateSerialLines()) return;
    if (this.lines().length === 0) {
      this.error.set(this.i18n.translate('purchaseInvoiceForm.needsLines'));
      return;
    }
    if (!this.currencyPublicId()) {
      this.error.set(this.i18n.translate('purchaseInvoiceForm.validationCurrencyRequired'));
      return;
    }

    const wasCreate = this.isCreate();
    this.saving.set(true);
    if (thenPost) this.posting.set(true);    this.validateSerialsNotRegistered()
      .pipe(
        switchMap((ok) => {
          if (!ok) {
            this.saving.set(false);
            this.posting.set(false);
            return EMPTY;
          }
          return this.runPersistDraft(wasCreate, thenPost);
        }),
      )
      .subscribe();
  }

  private runPersistDraft(wasCreate: boolean, thenPost: boolean): Observable<void> {
    const afterSave = (publicId: string) => {
      this.invoicePublicId.set(publicId);
      this.isCreate.set(false);
      this.refreshEligiblePurchaseOrders();
      if (thenPost) {
        this.executePost(publicId);
        return;
      }
      this.isDirty.set(false);
      this.success.set(this.i18n.translate('purchaseInvoiceForm.saveSuccess'));
      if (wasCreate) {
        void this.router.navigate(['/app/purchases/invoices', publicId, 'edit'], { replaceUrl: true });
      } else {
        this.loadInvoice(publicId);
      }
    };

    const finalizeSave = () => {
      this.saving.set(false);
      if (!thenPost) this.posting.set(false);
    };

    const payload = this.buildPayload();

    if (wasCreate) {
      return this.api.createDraft(payload).pipe(
        finalize(finalizeSave),
        tap({
          next: afterSave,
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        }),
        map(() => undefined),
      );
    }

    const pid = this.invoicePublicId();
    if (!pid) {
      finalizeSave();
      return of(undefined);
    }

    return this.api.updateDraft(pid, payload).pipe(
      finalize(finalizeSave),
      tap({
        next: () => afterSave(pid),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      }),
      map(() => undefined),
    );
  }

  private executePost(publicId: string): void {
    this.saving.set(false);
    this.posting.set(true);    this.api
      .post(publicId, this.buildPostPayload())
      .pipe(
        finalize(() => {
          this.posting.set(false);
        }),
      )
      .subscribe({
        next: () => {
          this.isDirty.set(false);
          this.success.set(this.i18n.translate('purchaseInvoiceForm.postSuccess'));
          void this.router.navigate(['/app/purchases/invoices', publicId]);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private validateTreasuryBalanceForPost(): boolean {
    if (!this.requiresPaymentInstrument() || !this.usesSafePayment()) {
      return true;
    }
    const paid = this.paymentAmountForPost();
    if (paid <= 0.0001) {
      return true;
    }
    const balances = this.safesWithBalance();
    if (balances.length === 0) {
      return true;
    }
    const safeId = this.form.controls.paymentSafePublicId.value.trim();
    const safe = safeId
      ? balances.find((row) => this.normalizeUnitId(row.publicId) === this.normalizeUnitId(safeId))
      : balances.find((row) => row.isMain) ?? balances[0];
    if (!safe) {
      return true;
    }
    if (safe.currentBalance + 0.0001 < paid) {
      this.error.set(
        this.i18n.translate('purchaseInvoiceErrors.insufficientCashWithAmounts', {
          balance: safe.currentBalance.toFixed(2),
          required: paid.toFixed(2),
          currency: safe.currencyCode?.trim() || this.currencyCode(),
        }),
      );
      return false;
    }
    return true;
  }

  private paymentAmountForPost(): number {
    if (this.isCashSettlement()) {
      return this.totals().netTotal;
    }
    return Number(this.form.controls.paidAmount.value) || 0;
  }

  private validatePaidAmountForPost(): boolean {
    if (this.isCashSettlement()) {
      return true;
    }
    const paid = Number(this.form.controls.paidAmount.value) || 0;
    const net = this.totals().netTotal;
    if (paid > net + 0.0001) {
      this.error.set(this.i18n.translate('purchaseInvoiceForm.validationPaidAmountExceedsTotal'));
      return false;
    }
    return true;
  }

  private validatePaymentForPost(): boolean {
    if (!this.requiresPaymentInstrument()) {
      return true;
    }
    const method = this.form.controls.paymentMethod.value;
    if (method === PurchaseInvoicePaymentMethod.Cash) {
      if (!this.form.controls.paymentSafePublicId.value.trim()) {
        this.error.set(this.i18n.translate('purchaseInvoiceForm.validationSafeRequired'));
        return false;
      }
      return true;
    }
    if (usesWalletPayment(method)) {
      if (!this.form.controls.paymentElectronicWalletPublicId.value.trim()) {
        this.error.set(this.i18n.translate('paymentMethod.validationWalletRequired'));
        return false;
      }
      return true;
    }
    if (
      method === PurchaseInvoicePaymentMethod.Card ||
      method === PurchaseInvoicePaymentMethod.Cheque ||
      method === PurchaseInvoicePaymentMethod.Instapay
    ) {
      if (!this.form.controls.paymentBankAccountPublicId.value.trim()) {
        this.error.set(this.i18n.translate('purchaseInvoiceForm.validationBankRequired'));
        return false;
      }
      if (
        (method === PurchaseInvoicePaymentMethod.Card ||
          method === PurchaseInvoicePaymentMethod.Cheque) &&
        !this.form.controls.paymentInstrumentNo.value.trim()
      ) {
        this.error.set(
          this.i18n.translate(
            method === PurchaseInvoicePaymentMethod.Card
              ? 'purchaseInvoiceForm.validationCardNoRequired'
              : 'purchaseInvoiceForm.validationChequeNoRequired',
          ),
        );
        return false;
      }
      return true;
    }
    this.error.set(this.i18n.translate('purchaseInvoiceForm.validationPaymentMethodRequired'));
    return false;
  }

  private buildPostPayload() {
    if (!this.requiresPaymentInstrument()) {
      return {};
    }
    const method = this.form.controls.paymentMethod.value;
    if (method === PurchaseInvoicePaymentMethod.Cash) {
      return {
        paymentMethod: method,
        paymentSafePublicId: this.form.controls.paymentSafePublicId.value.trim() || null,
      };
    }
    if (usesWalletPayment(method)) {
      return {
        paymentMethod: method,
        paymentElectronicWalletPublicId:
          this.form.controls.paymentElectronicWalletPublicId.value.trim() || null,
        paymentInstrumentNo: this.form.controls.paymentInstrumentNo.value.trim() || null,
      };
    }
    return {
      paymentMethod: method,
      paymentBankAccountPublicId:
        this.form.controls.paymentBankAccountPublicId.value.trim() || null,
      paymentInstrumentNo: this.form.controls.paymentInstrumentNo.value.trim() || null,
    };
  }

  private validateCreditDueDate(): boolean {
    if (this.settlementTerms() !== PurchaseSettlementTerms.Credit) {
      return true;
    }
    if (this.remainingAmount() <= 0) {
      return true;
    }
    if (!this.form.controls.dueDate.value?.trim()) {
      this.error.set(this.i18n.translate('purchaseInvoiceForm.validationDueDateRequired'));
      this.revealFieldErrors();
      return false;
    }
    return true;
  }

  private validateSerialLines(): boolean {
    const serials = this.lines()
      .filter((l) => l.hasSerial)
      .map((l) => l.serialNo?.trim() ?? '');
    if (serials.some((s) => !s)) {
      this.error.set(this.i18n.translate('purchaseInvoiceForm.validationSerialRequired'));
      return false;
    }
    if (hasDuplicateSerialNumbers(serials)) {
      this.error.set(this.i18n.translate('purchaseInvoiceForm.validationSerialDuplicate'));
      return false;
    }
    return true;
  }

  /**
   * Reject serials that are still on hand (`InStock`). A serial that was sold,
   * returned for service, or scrapped has left stock, so re-purchasing it is allowed.
   */
  private validateSerialsNotRegistered(): Observable<boolean> {
    const serialLines = this.lines().filter((l) => l.hasSerial && l.serialNo?.trim());
    if (serialLines.length === 0) {
      return of(true);
    }

    return forkJoin(
      serialLines.map((line) => {
        const serial = line.serialNo!.trim();
        return this.serialsApi
          .listPaged({
            pageNumber: 1,
            pageSize: 5,
            productPublicId: line.productPublicId,
            serialNo: serial,
            status: InventorySerialStatus.InStock,
          })
          .pipe(
            map((page) =>
              (page.items ?? []).some(
                (row) =>
                  row.serialNo.trim().toLowerCase() === serial.toLowerCase() &&
                  row.status === InventorySerialStatus.InStock,
              ),
            ),
            catchError(() => of(false)),
          );
      }),
    ).pipe(
      map((existsFlags) => {
        const hitIndex = existsFlags.findIndex(Boolean);
        if (hitIndex < 0) {
          return true;
        }
        const serial = serialLines[hitIndex]!.serialNo!.trim();
        this.error.set(
          this.i18n.translate('purchaseInvoiceErrors.serialAlreadyRegistered', { serial }),
        );
        return false;
      }),
    );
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
              map((page) => {
                const items = page.items ?? [];
                this.mergeProductBaseUnitsFromList(items);
                return items.map((row) => toOpeningBalanceProductOption(row));
              }),
              catchError(() => of([] as OpeningBalanceProductOption[])),
              finalize(() => this.productCatalogLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.apiProductHints.set(items));

    this.supplierSearchRequest
      .pipe(
        debounceTime(SUPPLIER_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.supplierOptions.set([]);
            return EMPTY;
          }
          this.supplierSearchLoading.set(true);
          return this.partnersApi
            .listPaged({
              pageNumber: 1,
              pageSize: 25,
              search: trimmed,
              partnerType: PartnerType.Supplier,
              includeInactive: false,
            })
            .pipe(
              map((page) => page.items ?? []),
              catchError(() => of([] as PartnerListItemDto[])),
              finalize(() => this.supplierSearchLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.supplierOptions.set(items));
  }

  private setupFormWatchers(): void {
    this.form.controls.currencyPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((publicId) => {
        const currency = this.findCurrencyByPublicId(publicId);
        if (!currency) {
          return;
        }
        this.currencyCode.set(currency.code);
        this.currencyPublicId.set(normalizeGuidString(currency.publicId) || currency.publicId);
      });

    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => {
        this.branchId.set(branchId);
        this.form.patchValue({ warehousePublicId: '', paymentSafePublicId: '' }, { emitEvent: false });
        this.warehousePublicId.set('');
        this.loadWarehousesForBranch(branchId);
        this.loadBanks();
        this.syncFieldDisabledStates();
        this.markDirty();
      });

    this.form.controls.warehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouseId) => {
        this.warehousePublicId.set(warehouseId);
        this.markDirty();
      });

    this.form.controls.purchaseOrderPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((poId) => {
        if (this.skipPurchaseOrderLoad) return;
        const trimmed = poId?.trim() ?? '';
        if (!trimmed) {
          if (this.linkedPurchaseOrderPublicId()) {
            this.unlockHeaderFields();
            this.markDirty();
          }
          return;
        }
        if (trimmed === this.linkedPurchaseOrderPublicId()) return;
        this.loadAndApplyPurchaseOrder(trimmed);
      });

    this.form.controls.settlementTerms.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((terms) => {
        this.settlementTerms.set(terms);
        this.syncDueDateDisabledState();
        this.syncPaidAmountForSettlement();
      });

    this.form.controls.paymentMethod.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((method) => {
        this.paymentMethod.set(method);
      });

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.markDirty());
  }

  private syncFieldDisabledStates(): void {
    this.syncWarehouseDisabledState();
    this.syncPurchaseOrderDisabledState();
    this.syncDueDateDisabledState();
  }

  private syncWarehouseDisabledState(): void {
    const ctrl = this.form.controls.warehousePublicId;
    const branchSelected = Boolean(this.branchId().trim());
    const branchLocked = this.form.controls.branchPublicId.disabled;
    if (!branchSelected || branchLocked) {
      ctrl.disable({ emitEvent: false });
      return;
    }
    ctrl.enable({ emitEvent: false });
  }

  private syncPurchaseOrderDisabledState(): void {
    const ctrl = this.form.controls.purchaseOrderPublicId;
    if (this.loadingPurchaseOrder()) {
      ctrl.disable({ emitEvent: false });
      return;
    }
    ctrl.enable({ emitEvent: false });
  }

  private syncDueDateDisabledState(): void {
    const ctrl = this.form.controls.dueDate;
    if (this.isCashSettlement()) {
      ctrl.disable({ emitEvent: false });
      return;
    }
    ctrl.enable({ emitEvent: false });
  }

  private syncPaidAmountForSettlement(): void {
    const net = this.totals().netTotal;
    if (this.settlementTerms() === PurchaseSettlementTerms.Cash) {
      this.form.controls.paidAmount.setValue(net);
    }
  }

  private refreshEligiblePurchaseOrders(): void {
    this.api
      .listEligiblePurchaseOrders(this.invoicePublicId() ?? undefined)
      .pipe(catchError(() => of([] as PurchaseOrderListItemDto[])))
      .subscribe((items) => {
        this.eligiblePurchaseOrders.set(items);
        const linkedId = this.linkedPurchaseOrderPublicId();
        if (linkedId) {
          this.ensurePurchaseOrderInList(linkedId, this.linkedPurchaseOrderDocumentNo());
        }
      });
  }

  private loadLookups(): void {
    forkJoin({
      branches: this.branchesApi
        .listPaged({ pageNumber: 1, pageSize: 200 })
        .pipe(catchError(() => of({ items: [] as BranchListItemDto[] }))),
      units: this.unitsApi.lookup().pipe(catchError(() => of([]))),
      costCenters: this.costCentersApi.lookup(false).pipe(catchError(() => of([]))),
      currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([]))),
      taxRates: this.taxRatesApi
        .listPaged({ pageNumber: 1, pageSize: 100, includeInactive: false })
        .pipe(map((page) => page.items ?? []), catchError(() => of([]))),
      eligibleOrders: this.api
        .listEligiblePurchaseOrders(this.invoicePublicId() ?? undefined)
        .pipe(catchError(() => of([] as PurchaseOrderListItemDto[]))),
      userReady:
        this.auth.user()?.systemUiPreferences != null
          ? of(undefined)
          : this.auth.loadCurrentUser().pipe(
              map(() => undefined),
              catchError(() => of(undefined)),
            ),
      catalog: this.loadProductCatalog(),
    })
      .pipe(
        switchMap((partial) =>
          this.reportCurrency.prepareDocumentCurrencyContext(partial.currencies).pipe(
            map((ctx) => ({
              ...partial,
              currencies: ctx.currencies,
              defaultCurrency: ctx.defaultCurrency,
            })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ branches, units, costCenters, currencies, taxRates, eligibleOrders, catalog, defaultCurrency }) => {
        this.branches.set(branches.items ?? []);
        this.units.set(units);
        this.costCenters.set(costCenters);
        this.currencies.set(currencies);
        this.eligiblePurchaseOrders.set(eligibleOrders);
        this.productOptions.set(catalog);
        this.defaultTaxRate.set(resolveDefaultTaxRate(taxRates));
        this.loadBanks();
        queueMicrotask(() => {
          this.assignDocumentDefaultCurrency(defaultCurrency);
          this.syncBranchIdFromForm();
        });
      });
  }

  private setupSafesLookupEffect(): void {
    this.safesLookupRequest
      .pipe(
        tap(() => this.safesLoading.set(true)),
        switchMap((branchArg) =>
          forkJoin({
            lookup: this.safesApi.lookup(branchArg).pipe(catchError(() => of([] as SafeLedgerLookupDto[]))),
            balances: branchArg
              ? this.safesBalanceApi
                  .listPaged({
                    pageNumber: 1,
                    pageSize: 100,
                    branchPublicId: branchArg,
                    includeInactive: false,
                  })
                  .pipe(
                    map((page) => page.items ?? []),
                    catchError(() => of([] as SafeListItemDto[])),
                  )
              : of([] as SafeListItemDto[]),
          }).pipe(
            finalize(() => this.safesLoading.set(false)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ lookup, balances }) => {
        this.safes.set(lookup);
        this.safesWithBalance.set(balances);
      });

    effect(() => {
      const branchId = this.branchId().trim();
      const branchArg = branchId ? normalizeGuidString(branchId) || branchId : undefined;
      this.safesLookupRequest.next(branchArg);
    });
  }

  private refreshSafesLookup(): void {
    this.syncBranchIdFromForm();
    const branchId = this.branchId().trim();
    const branchArg = branchId ? normalizeGuidString(branchId) || branchId : undefined;
    this.safesLookupRequest.next(branchArg);
  }

  private syncBranchIdFromForm(): void {
    const branch =
      this.form.controls.branchPublicId.value?.trim() ||
      this.form.getRawValue().branchPublicId?.trim() ||
      '';
    if (branch !== this.branchId()) {
      this.branchId.set(branch);
    }
  }

  private assignDocumentDefaultCurrency(currency: CodeLookupItem | null): void {
    if (!this.isCreate() || this.isLinkedToPurchaseOrder() || !currency) {
      return;
    }
    this.setCurrencyFromLookup(currency);
  }
  private findCurrencyByPublicId(publicId: string | null | undefined): CodeLookupItem | undefined {
    const id = publicId?.trim();
    if (!id) {
      return undefined;
    }
    const normalized = normalizeGuidString(id);
    return this.currencies().find(
      (c) => c.publicId === id || normalizeGuidString(c.publicId) === normalized,
    );
  }

  private setCurrencyFromLookup(currency: CodeLookupItem): void {
    const id = normalizeGuidString(currency.publicId) || currency.publicId;
    this.currencyPublicId.set(id);
    this.currencyCode.set(currency.code);
    this.form.controls.currencyPublicId.setValue(id, { emitEvent: false });
  }

  private setCurrencyFromSource(publicId: string, code: string): void {
    const trimmedId = publicId.trim();
    const trimmedCode = code.trim();
    const existing = this.findCurrencyByPublicId(trimmedId);
    if (existing) {
      this.setCurrencyFromLookup(existing);
      return;
    }

    const normalizedId = normalizeGuidString(trimmedId) || trimmedId;
    const fallback: CodeLookupItem = {
      publicId: normalizedId,
      code: trimmedCode,
      nameAr: trimmedCode,
      nameEn: trimmedCode,
    };
    this.currencies.update((rows) => {
      if (rows.some((c) => normalizeGuidString(c.publicId) === normalizedId)) {
        return rows;
      }
      return [...rows, fallback];
    });
    this.setCurrencyFromLookup(fallback);
  }

  private recalcAllLines(): void {
    const rate = this.effectiveTaxRatePercent();
    this.lines.update((rows) =>
      rows.map((line) => ({
        ...line,
        ...calcPurchaseOrderLineAmounts(line.qty, line.unitCost, line.discountAmount, rate),
      })),
    );
    this.syncPaidAmountForSettlement();
  }

  private currentLineTaxes(line: DraftLine) {
    const tax = this.defaultTaxRate();
    if (!this.includeTax() || !tax || line.taxAmount <= 0) return undefined;
    return [{ taxRatePublicId: tax.publicId, taxRateSnapshot: tax.rate, taxAmount: line.taxAmount }];
  }

  private loadProductCatalog() {
    return forkJoin({
      lookup: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      list: this.productsApi
        .listPaged({ pageNumber: 1, pageSize: PRODUCT_CATALOG_PAGE_SIZE, includeInactive: false })
        .pipe(map((page) => page.items ?? []), catchError(() => of([]))),
    }).pipe(
      map(({ lookup, list }) => {
        this.mergeProductBaseUnitsFromList(list);
        return mergeLookupWithListBarcodes(lookup, list);
      }),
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

  private loadBanks(): void {
    forkJoin({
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
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ banks, wallets, settings }) => {
        this.banks.set(banks);
        this.wallets.set(wallets);
        this.accountingSettings.set(settings);
      });
  }

  private loadInvoice(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (detail) => {
          if (detail.status !== DocumentStatus.Draft) {
            void this.router.navigate(['/app/purchases/invoices', publicId]);
            return;
          }
          this.applyDetail(detail);
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private applyDetail(detail: PurchaseInvoiceDetailDto): void {
    this.invoicePublicId.set(detail.publicId);
    this.documentNo.set(detail.documentNo);
    this.rowVersion.set(detail.rowVersion ?? null);
    this.isCreate.set(false);
    this.setCurrencyFromSource(detail.currencyPublicId, detail.currencyCode);
    this.includeTax.set(detail.taxAmount > 0);
    this.branchId.set(detail.branchPublicId);
    this.warehousePublicId.set(detail.warehousePublicId);
    this.loadWarehousesForBranch(detail.branchPublicId);

    this.selectedSupplier.set({
      publicId: detail.supplierPartnerPublicId,
      code: '',
      partnerType: PartnerType.Supplier,
      nameAr: detail.supplierNameAr,
      nameEn: detail.supplierNameEn,
      countryPublicId: null,
      openingBalance: 0,
      openingBalanceType: 1,
      isActive: true,
    });
    const name = this.i18n.lang() === 'en' ? detail.supplierNameEn : detail.supplierNameAr;
    this.supplierSearch.set(name ?? '');

    this.form.patchValue({
      purchaseOrderPublicId: detail.purchaseOrderPublicId ?? '',
      branchPublicId: detail.branchPublicId,
      warehousePublicId: detail.warehousePublicId,
      invoiceDate: detail.invoiceDate.slice(0, 10),
      dueDate: detail.dueDate?.slice(0, 10) ?? '',
      supplierInvoiceNo: detail.supplierInvoiceNo ?? '',
      settlementTerms: detail.settlementTerms,
      paidAmount: detail.paidAmount,
      paymentSafePublicId: '',
      exchangeRate: detail.exchangeRate,
      costCenterPublicId: detail.costCenterPublicId ?? '',
      notesAr: detail.notesAr ?? '',
      notesEn: detail.notesEn ?? '',
    });
    this.settlementTerms.set(detail.settlementTerms);

    this.lines.set(
      detail.lines.map((line) => {
        const unitId = this.normalizeUnitId(line.unitPublicId);
        const unit = this.findUnit(unitId);
        const names = this.resolveUnitNames(unitId, line.productPublicId, unit);
        return {
          id: line.publicId,
          productPublicId: line.productPublicId,
          productCode: line.productCode,
          productNameAr: line.productNameAr,
          productNameEn: line.productNameEn,
          productVariantPublicId: line.productVariantPublicId ?? null,
          unitPublicId: unitId,
          unitNameAr: line.unitNameAr?.trim() || names.nameAr,
          unitNameEn: line.unitNameEn?.trim() || names.nameEn,
          qty: line.qty,
          unitCost: line.unitCost,
          discountAmount: line.discountAmount,
          lineTotal: line.lineTotal,
          taxAmount: line.taxAmount,
          netLineTotal: line.netLineTotal,
          hasBatch: Boolean(line.batchNo?.trim() || line.productionDate || line.expiryDate),
          batchNo: line.batchNo ?? null,
          productionDate: line.productionDate?.slice(0, 10) ?? null,
          expiryDate: line.expiryDate?.slice(0, 10) ?? null,
          hasSerial: Boolean(line.serialNo?.trim()),
          serialNo: line.serialNo ?? null,
        };
      }),
    );
    this.landedCostAllocationMethod.set(
      detail.landedCostAllocationMethod ?? LandedCostAllocationMethod.ByCost,
    );
    this.extraCosts.set(
      (detail.extraCosts ?? []).map((c) => ({
        costType: c.costType,
        amount: c.amount,
        isCapitalizable: c.isCapitalizable,
        expenseAccountPublicId: c.expenseAccountPublicId,
        notesAr: c.notesAr,
        notesEn: c.notesEn,
      })),
    );
    this.allocationPreviewLines.set(
      detail.lines.map((line, i) => ({
        lineIndex: i,
        allocatedLandedCost: line.allocatedLandedCost ?? 0,
        lineExVat: Math.max(0, line.netLineTotal - line.taxAmount),
      })),
    );
    for (const line of this.lines()) {
      this.seedUnitFromLine(line);
    }
    this.enrichLinesWithProductUnits(this.lines());
    this.refreshLandedCostPreview();

    if (detail.purchaseOrderPublicId) {
      this.linkedPurchaseOrderPublicId.set(detail.purchaseOrderPublicId);
      this.linkedPurchaseOrderDocumentNo.set(detail.purchaseOrderDocumentNo ?? '');
      this.ensurePurchaseOrderInList(detail.purchaseOrderPublicId, detail.purchaseOrderDocumentNo);
      this.refreshEligiblePurchaseOrders();
      this.lockHeaderFields();
    } else {
      this.unlockHeaderFields();
    }

    this.attachments.set(mapAttachmentsFromDetail(detail.attachments ?? []));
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

  private loadAndApplyPurchaseOrder(publicId: string): void {
    this.loadingPurchaseOrder.set(true);
    this.syncPurchaseOrderDisabledState();    this.purchaseOrdersApi
      .getByPublicId(publicId)
      .pipe(finalize(() => {
        this.loadingPurchaseOrder.set(false);
        this.syncPurchaseOrderDisabledState();
      }))
      .subscribe({
        next: (detail) => {
          this.linkedPurchaseOrderPublicId.set(detail.publicId);
          this.linkedPurchaseOrderDocumentNo.set(detail.documentNo);
          this.ensurePurchaseOrderInList(detail.publicId, detail.documentNo);
          this.applyPurchaseOrderDetail(detail);
          this.lockHeaderFields();
          this.markDirty();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private applyPurchaseOrderDetail(detail: PurchaseOrderDetailDto): void {
    this.skipPurchaseOrderLoad = true;
    this.branchId.set(detail.branchPublicId);
    this.warehousePublicId.set(detail.warehousePublicId);
    this.loadWarehousesForBranch(detail.branchPublicId);
    this.setCurrencyFromSource(detail.currencyPublicId, detail.currencyCode);
    this.includeTax.set(detail.taxAmount > 0);

    this.selectedSupplier.set({
      publicId: detail.supplierPartnerPublicId,
      code: '',
      partnerType: PartnerType.Supplier,
      nameAr: detail.supplierNameAr,
      nameEn: detail.supplierNameEn,
      countryPublicId: null,
      openingBalance: 0,
      openingBalanceType: 1,
      isActive: true,
    });
    const supplierName = this.i18n.lang() === 'en' ? detail.supplierNameEn : detail.supplierNameAr;
    this.supplierSearch.set(supplierName ?? '');

    this.form.patchValue(
      {
        purchaseOrderPublicId: detail.publicId,
        branchPublicId: detail.branchPublicId,
        warehousePublicId: detail.warehousePublicId,
        invoiceDate: detail.orderDate.slice(0, 10),
        exchangeRate: detail.exchangeRate > 0 ? detail.exchangeRate : 1,
        costCenterPublicId: detail.costCenterPublicId ?? '',
        notesAr: detail.notesAr ?? '',
        notesEn: detail.notesEn ?? '',
      },
      { emitEvent: false },
    );
    this.skipPurchaseOrderLoad = false;

    const productIds = [...new Set(detail.lines.map((l) => l.productPublicId))];
    if (productIds.length === 0) {
      this.lines.set([]);
      this.syncPaidAmountForSettlement();
      return;
    }

    forkJoin(
      productIds.map((pid) =>
        this.productsApi.getByPublicId(pid).pipe(catchError(() => of(null))),
      ),
    ).subscribe((products) => {
      const productById = new Map(
        products
          .filter((p): p is NonNullable<typeof p> => p != null)
          .map((p) => [this.normalizeUnitId(p.publicId), p]),
      );
      for (const product of products) {
        if (product) {
          this.mergeProductUnitFromDetail(product);
        }
      }
      const rate = this.effectiveTaxRatePercent();
      const rows = detail.lines.flatMap((line) => {
        const product = productById.get(this.normalizeUnitId(line.productPublicId));
        if (!product) return [];
        return expandPurchaseOrderLineToDraftRows(line, product, rate, newLocalLineId);
      });
      this.lines.set(rows.map((row) => this.alignLineToProductUnit({
        ...row,
        unitPublicId: this.normalizeUnitId(row.unitPublicId),
      })));
      this.syncPaidAmountForSettlement();
    });
  }

  private ensurePurchaseOrderInList(publicId: string, documentNo?: string | null): void {
    const exists = this.eligiblePurchaseOrders().some((po) => po.publicId === publicId);
    if (exists) return;
    this.eligiblePurchaseOrders.update((rows) => [
      ...rows,
      {
        publicId,
        documentNo: documentNo ?? publicId,
        orderDate: '',
        branchPublicId: '',
        branchNameAr: '',
        branchNameEn: '',
        supplierPartnerPublicId: '',
        supplierNameAr: '',
        supplierNameEn: '',
        netTotal: 0,
        currencyCode: '',
        status: PoDocumentStatus.Posted,
        lineCount: 0,
      },
    ]);
  }

  private lockHeaderFields(): void {
    this.form.controls.branchPublicId.disable({ emitEvent: false });
    this.form.controls.warehousePublicId.disable({ emitEvent: false });
    this.form.controls.invoiceDate.disable({ emitEvent: false });
    this.form.controls.exchangeRate.disable({ emitEvent: false });
    this.form.controls.notesAr.enable({ emitEvent: false });
    this.form.controls.notesEn.enable({ emitEvent: false });
    this.form.controls.supplierInvoiceNo.enable({ emitEvent: false });
    this.form.controls.settlementTerms.enable({ emitEvent: false });
    this.form.controls.paidAmount.enable({ emitEvent: false });
    this.form.controls.paymentSafePublicId.enable({ emitEvent: false });
    this.form.controls.dueDate.enable({ emitEvent: false });
    this.syncFieldDisabledStates();
  }

  private unlockHeaderFields(): void {
    this.linkedPurchaseOrderPublicId.set(null);
    this.linkedPurchaseOrderDocumentNo.set('');
    this.form.controls.branchPublicId.enable({ emitEvent: false });
    this.form.controls.warehousePublicId.enable({ emitEvent: false });
    this.form.controls.invoiceDate.enable({ emitEvent: false });
    this.form.controls.exchangeRate.enable({ emitEvent: false });
    this.form.controls.notesAr.enable({ emitEvent: false });
    this.form.controls.notesEn.enable({ emitEvent: false });
    this.form.controls.supplierInvoiceNo.enable({ emitEvent: false });
    this.form.controls.settlementTerms.enable({ emitEvent: false });
    this.form.controls.paidAmount.enable({ emitEvent: false });
    this.form.controls.paymentSafePublicId.enable({ emitEvent: false });
    this.form.controls.dueDate.enable({ emitEvent: false });
    this.syncFieldDisabledStates();
  }

  private loadProductDetail(publicId: string): void {
    this.productsApi.getByPublicId(publicId).subscribe({
      next: (detail) => {
        if (this.normalizeUnitId(this.productId()) !== this.normalizeUnitId(detail.publicId)) {
          return;
        }
        this.selectedProductDetail.set(detail);
        this.mergeProductUnitFromDetail(detail);
        const unitId = this.resolveProductUnitId(detail);
        this.lineDraft.patchValue({ unitPublicId: unitId });
        if (detail.purchasePrice != null && detail.purchasePrice > 0) {
          this.draftUnitCost.set(String(detail.purchasePrice));
          this.lineDraft.patchValue({ unitCost: detail.purchasePrice });
        }
      },
      error: (err) => this.error.set(this.resolveError(err)),
    });
  }

  private updateLine(
    lineId: string,
    patch: Partial<
      Pick<
        DraftLine,
        | 'qty'
        | 'unitCost'
        | 'discountAmount'
        | 'unitPublicId'
        | 'unitNameAr'
        | 'unitNameEn'
        | 'batchNo'
        | 'productionDate'
        | 'expiryDate'
        | 'serialNo'
      >
    >,
  ): void {
    this.markDirty();
    this.lines.update((rows) =>
      rows.map((l) => {
        if (l.id !== lineId) return l;
        if (l.hasSerial && patch.qty !== undefined && patch.qty !== 1) {
          return l;
        }
        const qty = patch.qty ?? l.qty;
        const unitCost = patch.unitCost ?? l.unitCost;
        const discountAmount = patch.discountAmount ?? l.discountAmount;
        const amounts = calcPurchaseOrderLineAmounts(
          qty,
          unitCost,
          discountAmount,
          this.effectiveTaxRatePercent(),
        );
        return { ...l, ...patch, ...amounts };
      }),
    );
    this.syncPaidAmountForSettlement();
  }

  private buildPayload(
    settlementOverride?: PurchaseSettlementTermsValue,
    forceCashPaid = false,
  ): PurchaseInvoiceDraftPayload {
    const v = this.form.getRawValue();
    const totals = this.totals();
    const supplier = this.selectedSupplier()!;
    const settlementTerms = settlementOverride ?? v.settlementTerms;
    const isCash = settlementTerms === PurchaseSettlementTerms.Cash;
    const paidAmount = isCash || forceCashPaid ? totals.netTotal : Number(v.paidAmount) || 0;
    const purchaseOrderPublicId =
      (this.linkedPurchaseOrderPublicId() ?? v.purchaseOrderPublicId?.trim()) || null;

    return {
      branchPublicId: v.branchPublicId,
      warehousePublicId: v.warehousePublicId,
      supplierPartnerPublicId: supplier.publicId,
      currencyPublicId: this.currencyPublicId(),
      settlementTerms,
      invoiceDate: this.isoDateTime(v.invoiceDate),
      dueDate: v.dueDate?.trim() ? this.isoDateTime(v.dueDate) : null,
      supplierInvoiceNo: v.supplierInvoiceNo?.trim() || null,
      notesAr: v.notesAr?.trim() || null,
      notesEn: v.notesEn?.trim() || null,
      costCenterPublicId: v.costCenterPublicId?.trim() || null,
      exchangeRate: v.exchangeRate,
      subTotal: totals.subTotal,
      discountType: null,
      discountValue: 0,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      extraAmount: totals.extraAmount,
      netTotal: totals.netTotal,
      paidAmount,
      purchaseOrderPublicId,
      landedCostAllocationMethod: this.landedCostAllocationMethod(),
      extraCosts: this.extraCosts(),
      rowVersion: this.rowVersion(),
      lines: this.lines().map((l, index) => {
        const preview = this.allocationPreviewLines().find((p) => p.lineIndex === index);
        return {
          productPublicId: l.productPublicId,
          productVariantPublicId: l.productVariantPublicId,
          unitPublicId: l.unitPublicId,
          qty: l.qty,
          unitCost: l.unitCost,
          lineTotal: l.lineTotal,
          discountAmount: l.discountAmount,
          taxAmount: l.taxAmount,
          netLineTotal: l.netLineTotal,
          batchNo: l.batchNo,
          productionDate: l.productionDate ? this.isoDateTime(l.productionDate) : null,
          expiryDate: l.expiryDate ? this.isoDateTime(l.expiryDate) : null,
          serialNo: l.serialNo,
          taxes: this.currentLineTaxes(l),
          allocatedLandedCost: preview?.allocatedLandedCost ?? 0,
        };
      }),
    };
  }

  protected addExtraCost(): void {
    this.markDirty();
    this.extraCosts.update((rows) => [
      ...rows,
      {
        costType: PurchaseExtraCostType.Freight,
        amount: 0,
        isCapitalizable: true,
        notesAr: null,
        notesEn: null,
      },
    ]);
    this.refreshLandedCostPreview();
  }

  protected removeExtraCost(index: number): void {
    this.markDirty();
    this.extraCosts.update((rows) => rows.filter((_, i) => i !== index));
    this.refreshLandedCostPreview();
  }

  protected updateExtraCost(
    index: number,
    patch: Partial<PurchaseInvoiceExtraCostInput>,
  ): void {
    this.markDirty();
    this.extraCosts.update((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
    this.refreshLandedCostPreview();
  }

  protected onExtraCostTypeChange(index: number, value: number | PurchaseExtraCostTypeValue): void {
    this.updateExtraCost(index, { costType: value as PurchaseExtraCostTypeValue });
  }

  protected setLandedCostAllocationMethod(method: number | LandedCostAllocationMethodValue): void {
    this.markDirty();
    this.landedCostAllocationMethod.set(method as LandedCostAllocationMethodValue);
    this.refreshLandedCostPreview();
  }

  protected updateManualAllocation(lineIndex: number, amount: number): void {
    this.markDirty();
    this.allocationPreviewLines.update((rows) =>
      rows.map((r) =>
        r.lineIndex === lineIndex ? { ...r, allocatedLandedCost: Number(amount) || 0 } : r,
      ),
    );
  }

  protected refreshLandedCostPreview(): void {
    const lines = this.lines();
    const extraCosts = this.extraCosts();
    if (!lines.length || !extraCosts.some((c) => c.isCapitalizable && c.amount > 0)) {
      this.allocationPreviewLines.set(
        lines.map((l, i) => ({
          lineIndex: i,
          allocatedLandedCost: 0,
          lineExVat: Math.max(0, l.netLineTotal - l.taxAmount),
        })),
      );
      return;
    }

    this.api
      .previewLandedCost({
        allocationMethod: this.landedCostAllocationMethod(),
        extraCosts,
        lines: lines.map((l, i) => ({
          productPublicId: l.productPublicId,
          qty: l.qty,
          netLineTotal: l.netLineTotal,
          taxAmount: l.taxAmount,
          allocatedLandedCost:
            this.allocationPreviewLines().find((p) => p.lineIndex === i)?.allocatedLandedCost ?? 0,
        })),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preview) => {
          this.allocationPreviewLines.set(
            preview.lines.map((l) => ({
              lineIndex: l.lineIndex,
              allocatedLandedCost: l.allocatedLandedCost,
              lineExVat: l.lineExVat,
            })),
          );
        },
        error: () => {
          /* keep last preview */
        },
      });
  }

  private resetLineDraft(): void {
    this.lineDraft.reset({ productPublicId: '', unitPublicId: '', qty: 1, unitCost: 0, discountAmount: 0 });
    this.productSearch.set('');
    this.productId.set('');
    this.selectedProductDetail.set(null);
    this.draftQty.set('1');
    this.draftUnitCost.set('0');
    this.draftDiscount.set('0');
    this.draftBatchNo.set('');
    this.draftProductionDate.set('');
    this.draftExpiryDate.set('');
  }

  private markDirty(): void {
    this.isDirty.set(true);
  }

  private revealFieldErrors(): void {
    this.showFieldErrors.set(true);
  }

  private setControlError(control: AbstractControl, errorKey: string): void {
    control.setErrors({ [errorKey]: true });
    control.markAsTouched();
    this.revealFieldErrors();
  }

  private clearControlError(control: AbstractControl, errorKey: string): void {
    const errors = control.errors;
    if (!errors?.[errorKey]) return;
    const { [errorKey]: _removed, ...rest } = errors;
    control.setErrors(Object.keys(rest).length > 0 ? rest : null);
  }

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private isoDateTime(dateOnly: string): string {
    return `${dateOnly}T12:00:00Z`;
  }

  private resolveError(err: unknown): string {
    return resolvePurchaseInvoiceError(err, this.i18n, 'purchaseInvoiceForm.actionFailed');
  }
}
