import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators, type AbstractControl } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Subject,
  catchError,
  debounceTime,
  finalize,
  forkJoin,
  map,
  of,
  switchMap,
} from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { BranchesService } from '../../../../core/branches/branches.service';
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { TaxRatesService } from '../../../../core/tax-rates/tax-rates.service';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { PartnerListItemDto } from '../../../../core/models/partner.model';
import { PartnerType } from '../../../../core/models/partner.model';
import type { ProductDetailDto } from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import {
  DocumentStatus,
  PurchaseSettlementTerms,
  type PurchaseInvoiceDetailDto,
  type PurchaseInvoiceDraftPayload,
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
  filterOpeningBalanceProducts,
  mergeLookupWithListBarcodes,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { ReportCurrencyService } from '../../../accounting-reports/report-currency.service';
import { userDefaultCurrencyCode } from '../../../accounting-reports/report-currency.util';
import {
  PurchaseInvoicePostModalComponent,
  type PurchaseInvoicePostConfirm,
} from '../purchase-invoice-post-modal/purchase-invoice-post-modal.component';
import {
  calcDocumentTotals,
  calcPurchaseOrderLineAmounts,
  resolveDefaultTaxRate,
  roundMoney,
  type PurchaseOrderDefaultTaxRate,
} from '../purchase-invoice.util';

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
}

function newLocalLineId(): string {
  return `local-${crypto.randomUUID()}`;
}

@Component({
  selector: 'app-add-edit-purchase-invoice',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    DecimalPipe,
    FormFieldFooterComponent,
    PurchaseInvoicePostModalComponent,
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
  @ViewChild('productSearchInput') private productSearchInput?: ElementRef<HTMLInputElement>;

  protected readonly PurchaseSettlementTerms = PurchaseSettlementTerms;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseInvoicesService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly taxRatesApi = inject(TaxRatesService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly safesApi = inject(SafesLookupService);

  private readonly productSearchRequest = new Subject<string>();
  private readonly supplierSearchRequest = new Subject<string>();

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly posting = signal(false);
  protected readonly addingLine = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);
  protected readonly isCreate = signal(true);
  protected readonly invoicePublicId = signal<string | null>(null);
  protected readonly documentNo = signal('');
  protected readonly rowVersion = signal<string | null>(null);
  protected readonly lines = signal<DraftLine[]>([]);
  protected readonly postModalOpen = signal(false);
  protected readonly pendingPostAfterSave = signal(false);

  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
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
  protected readonly canPostInvoice = computed(() => authHasPurchaseInvoiceApprovePermission(this.auth));
  protected readonly isCashSettlement = computed(
    () => this.form.controls.settlementTerms.value === PurchaseSettlementTerms.Cash,
  );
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

  protected readonly totals = computed(() => calcDocumentTotals(this.lines()));
  protected readonly remainingAmount = computed(() =>
    roundMoney(Math.max(0, this.totals().netTotal - (Number(this.form.controls.paidAmount.value) || 0))),
  );

  protected readonly totalItems = computed(() => this.lines().length);
  protected readonly hasBatchLines = computed(() => this.lines().some((l) => l.hasBatch));

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    invoiceDate: [this.todayIso(), Validators.required],
    dueDate: [''],
    supplierInvoiceNo: [''],
    settlementTerms: [PurchaseSettlementTerms.Cash as PurchaseSettlementTermsValue, Validators.required],
    paidAmount: [0, [Validators.min(0)]],
    paymentSafePublicId: [''],
    exchangeRate: [1, [Validators.required, Validators.min(0.0001)]],
    notesAr: [''],
    notesEn: [''],
  });

  protected readonly lineDraft = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    unitPublicId: ['', Validators.required],
    qty: [1, [Validators.required, Validators.min(0.0001)]],
    unitCost: [0, [Validators.required, Validators.min(0)]],
    discountAmount: [0, [Validators.min(0)]],
  });

  constructor() {
    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.invoicePublicId.set(pid && !isNew ? pid : null);

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.isCreate() && this.currencies().length > 0) {
        this.applyDefaultCurrency(this.currencies());
      }
    });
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

  protected safeLabel(s: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? s.nameEn || s.nameAr : s.nameAr || s.nameEn;
    return `${s.code} — ${name}`;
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

  protected lineProductName(line: DraftLine): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitLabel(line: DraftLine): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected cancel(): void {
    void this.router.navigate(['/app/purchases/invoices']);
  }

  protected saveDraft(): void {
    this.persistDraft(false);
  }

  protected saveAndPost(): void {
    this.persistDraft(true);
  }

  protected closePostModal(): void {
    this.postModalOpen.set(false);
    this.pendingPostAfterSave.set(false);
    this.posting.set(false);
  }

  protected onPostConfirmed(result: PurchaseInvoicePostConfirm): void {
    const pid = this.invoicePublicId();
    if (!pid) {
      this.closePostModal();
      return;
    }
    this.postModalOpen.set(false);
    this.posting.set(true);
    this.error.set(null);

    const payload = this.buildPayload(result.settlementTerms, result.settlementTerms === PurchaseSettlementTerms.Cash);
    this.api
      .updateDraft(pid, payload)
      .pipe(
        switchMap(() =>
          this.api.post(pid, {
            paymentSafePublicId: result.paymentSafePublicId,
          }),
        ),
        finalize(() => {
          this.posting.set(false);
          this.pendingPostAfterSave.set(false);
        }),
      )
      .subscribe({
        next: () => {
          this.isDirty.set(false);
          this.success.set(this.i18n.translate('purchaseInvoiceForm.postSuccess'));
          void this.router.navigate(['/app/purchases/invoices', pid]);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected onSettlementTermsChange(terms: PurchaseSettlementTermsValue): void {
    this.form.patchValue({ settlementTerms: terms });
    this.syncPaidAmountForSettlement();
    this.markDirty();
  }

  protected onIncludeTaxChange(enabled: boolean): void {
    this.includeTax.set(enabled);
    this.recalcAllLines();
    this.markDirty();
  }

  protected onCurrencyChange(publicId: string): void {
    const currency = this.currencies().find((c) => c.publicId === publicId);
    this.currencyPublicId.set(publicId);
    this.currencyCode.set(currency?.code ?? '');
    this.markDirty();
  }

  protected onPaidAmountInput(value: string): void {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return;
    this.form.patchValue({ paidAmount: n }, { emitEvent: false });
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
    this.lineDraft.patchValue({ productPublicId: p.publicId });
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

  protected onLineUnitChange(line: DraftLine, unitPublicId: string): void {
    const unitId = this.normalizeUnitId(unitPublicId);
    const unit = this.units().find((u) => this.normalizeUnitId(u.publicId) === unitId);
    this.updateLine(line.id, {
      unitPublicId: unitId,
      unitNameAr: unit?.nameAr ?? line.unitNameAr,
      unitNameEn: unit?.nameEn ?? line.unitNameEn,
    });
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

    const unitId =
      this.normalizeUnitId(this.lineDraft.controls.unitPublicId.value) ||
      this.normalizeUnitId(detail.baseUnitPublicId);
    const unit = this.units().find((u) => this.normalizeUnitId(u.publicId) === unitId);
    const amounts = calcPurchaseOrderLineAmounts(
      qty,
      unitCost,
      discountAmount,
      this.effectiveTaxRatePercent(),
    );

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
      unitCost,
      discountAmount,
      ...amounts,
      hasBatch: detail.hasBatch,
      batchNo,
      productionDate,
      expiryDate,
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
    if (thenPost) this.posting.set(true);
    this.error.set(null);
    this.success.set(null);

    const afterSave = (publicId: string) => {
      this.invoicePublicId.set(publicId);
      this.isCreate.set(false);
      if (thenPost) {
        this.pendingPostAfterSave.set(true);
        this.postModalOpen.set(true);
        this.saving.set(false);
        this.posting.set(false);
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
      this.api
        .createDraft(payload)
        .pipe(finalize(finalizeSave))
        .subscribe({
          next: afterSave,
          error: (err: unknown) => this.error.set(this.resolveError(err)),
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
      error: (err: unknown) => this.error.set(this.resolveError(err)),
    });
  }

  private validateCreditDueDate(): boolean {
    if (this.form.controls.settlementTerms.value !== PurchaseSettlementTerms.Credit) {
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
    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => {
        this.branchId.set(branchId);
        this.form.patchValue({ warehousePublicId: '', paymentSafePublicId: '' }, { emitEvent: false });
        this.warehousePublicId.set('');
        this.loadWarehousesForBranch(branchId);
        this.loadSafesForBranch(branchId);
        this.markDirty();
      });

    this.form.controls.warehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouseId) => {
        this.warehousePublicId.set(warehouseId);
        this.markDirty();
      });

    this.form.controls.settlementTerms.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncPaidAmountForSettlement());

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.markDirty());
  }

  private syncPaidAmountForSettlement(): void {
    const net = this.totals().netTotal;
    if (this.form.controls.settlementTerms.value === PurchaseSettlementTerms.Cash) {
      this.form.patchValue({ paidAmount: net }, { emitEvent: false });
    }
  }

  private loadLookups(): void {
    forkJoin({
      branches: this.branchesApi
        .listPaged({ pageNumber: 1, pageSize: 200 })
        .pipe(catchError(() => of({ items: [] as BranchListItemDto[] }))),
      units: this.unitsApi.lookup().pipe(catchError(() => of([]))),
      currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([]))),
      taxRates: this.taxRatesApi
        .listPaged({ pageNumber: 1, pageSize: 100, includeInactive: false })
        .pipe(map((page) => page.items ?? []), catchError(() => of([]))),
      catalog: this.loadProductCatalog(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, units, currencies, taxRates, catalog }) => {
        this.branches.set(branches.items ?? []);
        this.units.set(units);
        this.currencies.set(currencies);
        this.productOptions.set(catalog);
        this.defaultTaxRate.set(resolveDefaultTaxRate(taxRates));
        if (this.isCreate()) {
          this.applyDefaultCurrency(currencies);
        }
      });
  }

  private applyDefaultCurrency(currencies: CodeLookupItem[]): void {
    const preferredCode =
      userDefaultCurrencyCode(this.auth.user())?.trim() ||
      this.reportCurrency.defaultCurrencyCode()?.trim() ||
      '';
    const matched = preferredCode
      ? currencies.find((c) => c.code.trim().toUpperCase() === preferredCode.toUpperCase())
      : null;
    const currency = matched ?? currencies[0];
    if (currency) {
      this.currencyPublicId.set(currency.publicId);
      this.currencyCode.set(currency.code);
    }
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

  private loadSafesForBranch(branchPublicId: string): void {
    if (!branchPublicId?.trim()) {
      this.safes.set([]);
      return;
    }
    this.safesApi
      .lookup(branchPublicId)
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.safes.set(items));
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
    this.currencyPublicId.set(detail.currencyPublicId);
    this.currencyCode.set(detail.currencyCode);
    this.includeTax.set(detail.taxAmount > 0);
    this.branchId.set(detail.branchPublicId);
    this.warehousePublicId.set(detail.warehousePublicId);
    this.loadWarehousesForBranch(detail.branchPublicId);
    this.loadSafesForBranch(detail.branchPublicId);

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
      branchPublicId: detail.branchPublicId,
      warehousePublicId: detail.warehousePublicId,
      invoiceDate: detail.invoiceDate.slice(0, 10),
      dueDate: detail.dueDate?.slice(0, 10) ?? '',
      supplierInvoiceNo: detail.supplierInvoiceNo ?? '',
      settlementTerms: detail.settlementTerms,
      paidAmount: detail.paidAmount,
      paymentSafePublicId: '',
      exchangeRate: detail.exchangeRate,
      notesAr: detail.notesAr ?? '',
      notesEn: detail.notesEn ?? '',
    });

    this.lines.set(
      detail.lines.map((line) => ({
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
        unitCost: line.unitCost,
        discountAmount: line.discountAmount,
        lineTotal: line.lineTotal,
        taxAmount: line.taxAmount,
        netLineTotal: line.netLineTotal,
        hasBatch: Boolean(line.batchNo?.trim() || line.productionDate || line.expiryDate),
        batchNo: line.batchNo ?? null,
        productionDate: line.productionDate?.slice(0, 10) ?? null,
        expiryDate: line.expiryDate?.slice(0, 10) ?? null,
      })),
    );

    this.isDirty.set(false);
  }

  private loadProductDetail(publicId: string): void {
    this.productsApi.getByPublicId(publicId).subscribe({
      next: (detail) => {
        this.selectedProductDetail.set(detail);
        const unitId = this.normalizeUnitId(detail.baseUnitPublicId);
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
      >
    >,
  ): void {
    this.markDirty();
    this.lines.update((rows) =>
      rows.map((l) => {
        if (l.id !== lineId) return l;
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
      exchangeRate: v.exchangeRate,
      subTotal: totals.subTotal,
      discountType: null,
      discountValue: 0,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      extraAmount: 0,
      netTotal: totals.netTotal,
      paidAmount,
      rowVersion: this.rowVersion(),
      lines: this.lines().map((l) => ({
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
        taxes: this.currentLineTaxes(l),
      })),
    };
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
    return resolvePurchaseInvoiceError(err, this.i18n, 'purchaseInvoiceForm.loadError');
  }
}
