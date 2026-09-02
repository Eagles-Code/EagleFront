import { createToastSuccessSignal, createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { DecimalFormatPipe } from '../../../../core/currency';
import { CurrencyAmountPipe } from '../../../../core/currency';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  inject,
  signal, effect } from '@angular/core';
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
import { CostCentersService } from '../../../../core/accounting/cost-centers.service';
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { PrintExportFacade } from '../../../../core/print-export/services/print-export-facade.service';
import { TaxRatesService } from '../../../../core/tax-rates/tax-rates.service';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import type { CostCenterLookupDto } from '../../../../core/models/cost-center.model';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { PartnerListItemDto } from '../../../../core/models/partner.model';
import { PartnerType } from '../../../../core/models/partner.model';
import type { ProductDetailDto, ProductListItemDto } from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import {
  DocumentStatus,
  type PurchaseRequestDetailDto,
  type PurchaseRequestDraftPayload,
} from '../../../../core/purchases/purchase-request.model';
import {
  authHasPurchaseRequestCreatePermission,
  authHasPurchaseRequestEditPermission,
} from '../../../../core/purchases/purchase-request-permissions';
import { resolvePurchaseRequestError } from '../../../../core/purchases/purchase-request-error.util';
import { PurchaseRequestsService } from '../../../../core/purchases/purchase-requests.service';
import {
  filterOpeningBalanceProducts,
  findExactOpeningBalanceProduct,
  mergeLookupWithListBarcodes,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { ReportCurrencyService } from '../../../accounting-reports/report-currency.service';
import { userDefaultCurrencyCode } from '../../../accounting-reports/report-currency.util';
import { buildPurchaseRequestPrintDocument } from '../purchase-request-print.util';
import { AppFilterAutocompleteOpenDirective } from '../../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import {
  calcDocumentTotals,
  calcLineAmounts,
  resolveDefaultTaxRate,
  type PurchaseRequestDefaultTaxRate,
} from '../purchase-request.util';

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const SUPPLIER_SEARCH_DEBOUNCE_MS = 300;
const PRODUCT_CATALOG_PAGE_SIZE = 200;

interface ProductUnitHint {
  unitId: string;
  nameAr: string;
  nameEn: string;
  code: string;
}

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
  lineTotal: number;
  taxAmount: number;
  netLineTotal: number;
}

function newLocalLineId(): string {
  return `local-${crypto.randomUUID()}`;
}

@Component({
  selector: 'app-add-edit-purchase-request',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe, FormFieldFooterComponent,
    CurrencyAmountPipe,
  
    DecimalFormatPipe,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './add-edit-purchase-request.component.html',
  styleUrls: [
    '../../../inventory/inventory-transfers/_inventory-document-form.scss',
    '../../../inventory/inventory-transfers/add-edit-inventory-transfer/add-edit-inventory-transfer.component.scss',
    './add-edit-purchase-request.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditPurchaseRequestComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild('productSearchInput') private productSearchInput?: ElementRef<HTMLInputElement>;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseRequestsService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly taxRatesApi = inject(TaxRatesService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly printExport = inject(PrintExportFacade);

  private readonly productSearchRequest = new Subject<string>();
  private readonly supplierSearchRequest = new Subject<string>();

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly addingLine = signal(false);  protected readonly isCreate = signal(true);
  protected readonly requestPublicId = signal<string | null>(null);
  protected readonly documentNo = signal('');
  protected readonly rowVersion = signal<string | null>(null);
  protected readonly lines = signal<DraftLine[]>([]);

  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly currencyPublicId = signal('');
  protected readonly currencyCode = signal('');
  protected readonly includeTax = signal(false);
  protected readonly defaultTaxRate = signal<PurchaseRequestDefaultTaxRate | null>(null);

  protected readonly effectiveTaxRatePercent = computed(() =>
    this.includeTax() ? (this.defaultTaxRate()?.rate ?? 0) : 0,
  );

  protected readonly productSearch = signal('');
  protected readonly productId = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productCatalogLoading = signal(false);
  protected readonly productDetailLoading = signal(false);
  protected readonly selectedProductDetail = signal<ProductDetailDto | null>(null);
  private readonly productBaseUnits = signal<Map<string, ProductUnitHint>>(new Map());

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

  protected readonly hasUnsavedChanges = computed(() => this.isDirty());

  protected readonly branchFieldErrorKeys: Record<string, string> = {
    required: 'purchaseRequestForm.validationBranchRequired',
  };

  protected readonly warehouseFieldErrorKeys: Record<string, string> = {
    required: 'purchaseRequestForm.validationWarehouseRequired',
  };

  protected readonly requestDateErrorKeys: Record<string, string> = {
    required: 'purchaseRequestForm.validationRequestDateRequired',
  };

  protected readonly lineDraftProductErrorKeys: Record<string, string> = {
    required: 'purchaseRequestForm.errorProductRequired',
    notFound: 'purchaseRequestForm.productSearchEmpty',
  };

  protected readonly lineDraftQtyErrorKeys: Record<string, string> = {
    min: 'purchaseRequestForm.invalidQty',
    required: 'purchaseRequestForm.invalidQty',
  };

  protected readonly lineDraftUnitCostErrorKeys: Record<string, string> = {
    min: 'purchaseRequestForm.invalidUnitCost',
    required: 'purchaseRequestForm.invalidUnitCost',
  };

  protected readonly lineDraft = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    unitPublicId: ['', Validators.required],
    qty: [1, [Validators.required, Validators.min(0.0001)]],
    unitCost: [0, [Validators.required, Validators.min(0)]],
  });

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    requestDate: [this.todayIso(), Validators.required],
    requiredDate: [''],
    costCenterPublicId: [''],
    notesAr: [''],
    notesEn: [''],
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

  protected readonly filteredSupplierSuggestions = computed(() => this.supplierOptions().slice(0, 20));

  protected readonly canPickProducts = computed(
    () => Boolean(this.branchId().trim() && this.warehousePublicId().trim()),
  );

  protected readonly totals = computed(() => calcDocumentTotals(this.lines()));

  protected readonly totalItems = computed(() => this.lines().length);

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseRequestForm.noPermission'), 'add-edit-purchase-request-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.requestPublicId.set(pid && !isNew ? pid : null);

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.isCreate() && this.currencies().length > 0) {
        this.applyDefaultCurrency(this.currencies());
      }
    });
    this.loadLookups();
    this.setupSearchStreams();
    this.setupFormWatchers();

    if (pid && !isNew) {
      this.loadRequest(pid);
    } else {
      this.loading.set(false);
    }
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasPurchaseRequestCreatePermission(this.auth)
      : authHasPurchaseRequestEditPermission(this.auth);
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected costCenterLabel(c: CostCenterLookupDto): string {
    const name = this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
    return c.code ? `${name} (${c.code})` : name;
  }

  protected currencyLabel(): string {
    const currency = this.currencies().find((c) => c.publicId === this.currencyPublicId());
    if (!currency) {
      return this.currencyCode() || '—';
    }
    const name = this.i18n.lang() === 'en' ? currency.nameEn : currency.nameAr;
    return `${name} (${currency.code})`;
  }

  protected defaultTaxLabel(): string {
    const tax = this.defaultTaxRate();
    if (!tax) {
      return '—';
    }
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
    const stored = this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
    if (stored?.trim()) {
      return stored;
    }
    const unit = this.findUnit(line.unitPublicId);
    if (unit) {
      return this.i18n.lang() === 'en' ? unit.nameEn : unit.nameAr;
    }
    return '—';
  }

  protected cancel(): void {
    void this.router.navigate(['/app/purchases/requests']);
  }

  protected saveDraft(): void {
    this.persistDraft(false);
  }

  protected saveDraftAndPrint(): void {
    this.persistDraft(true);
  }

  protected onIncludeTaxChange(enabled: boolean): void {
    this.includeTax.set(enabled);
    this.recalcAllLines();
    this.markDirty();
  }

  private persistDraft(printAfter: boolean): void {
    if (!this.canAccessPage()) return;
    if (this.form.invalid) {
      this.revealFieldErrors();
      this.form.markAllAsTouched();
      return;
    }
    if (this.lines().length === 0) {
      this.error.set(this.i18n.translate('purchaseRequestForm.needsLines'));
      return;
    }
    if (!this.currencyPublicId()) {
      this.error.set(this.i18n.translate('purchaseRequestForm.validationCurrencyRequired'));
      return;
    }
    if (this.includeTax() && !this.defaultTaxRate()) {
      this.error.set(this.i18n.translate('purchaseRequestForm.validationTaxRequired'));
      return;
    }

    this.saving.set(true);    const payload = this.buildPayload();

    if (this.isCreate()) {
      this.api
        .createDraft(payload)
        .pipe(finalize(() => this.saving.set(false)))
        .subscribe({
          next: (newId) => {
            this.isDirty.set(false);
            this.success.set(this.i18n.translate('purchaseRequestForm.saveSuccess'));
            if (newId?.trim()) {
              this.requestPublicId.set(newId);
              this.isCreate.set(false);
              this.afterSave(newId, printAfter, true);
            }
          },
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }

    const pid = this.requestPublicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }

    this.api
      .updateDraft(pid, payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.isDirty.set(false);
          this.success.set(this.i18n.translate('purchaseRequestForm.saveSuccess'));
          this.afterSave(pid, printAfter, false);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private afterSave(publicId: string, printAfter: boolean, navigateToEdit: boolean): void {
    if (printAfter) {
      this.api.getByPublicId(publicId).subscribe({
        next: (detail) => {
          this.printPurchaseRequest(detail);
          if (navigateToEdit) {
            void this.router.navigate(['/app/purchases/requests', publicId, 'edit'], { replaceUrl: true });
          } else {
            this.applyDetail(detail);
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
      return;
    }

    if (navigateToEdit) {
      void this.router.navigate(['/app/purchases/requests', publicId, 'edit'], { replaceUrl: true });
      return;
    }

    this.loadRequest(publicId);
  }

  private printPurchaseRequest(detail: PurchaseRequestDetailDto): void {
    this.printExport.preview(buildPurchaseRequestPrintDocument(detail, this.i18n), {
      resourceCode: 'purchases.purchase-request',
      fileName: `purchase-request-${detail.documentNo}`,
      documentKind: 'purchase-request',
    });
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productId.set('');
    this.lineDraft.patchValue({ productPublicId: '' });
    this.selectedProductDetail.set(null);
    this.clearControlError(this.lineDraft.controls.productPublicId, 'required');
    this.clearControlError(this.lineDraft.controls.productPublicId, 'notFound');
    this.productPickerOpen.set(value.trim().length > 0);
    if (!value.trim()) this.apiProductHints.set([]);
    this.productSearchRequest.next(value);
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.lineDraft.patchValue({ productPublicId: p.publicId, unitPublicId: '' });
    this.selectedProductDetail.set(null);
    this.clearControlError(this.lineDraft.controls.productPublicId, 'required');
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.apiProductHints.set([]);
    this.applyProductUnitHint(p.publicId);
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
      this.clearControlError(this.lineDraft.controls.qty, 'min');
    }
  }

  protected onDraftUnitCostInput(value: string): void {
    this.draftUnitCost.set(value);
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) {
      this.lineDraft.patchValue({ unitCost: n }, { emitEvent: false });
      this.clearControlError(this.lineDraft.controls.unitCost, 'min');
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

  protected onLineUnitChange(line: DraftLine, unitPublicId: string): void {
    const unitId = this.normalizeUnitId(unitPublicId);
    const unit = this.units().find((u) => this.normalizeUnitId(u.publicId) === unitId);
    this.updateLine(line.id, {
      unitPublicId: unitId,
      unitNameAr: unit?.nameAr ?? line.unitNameAr,
      unitNameEn: unit?.nameEn ?? line.unitNameEn,
    });
  }

  protected removeLine(line: DraftLine): void {
    this.markDirty();
    this.lines.update((rows) => rows.filter((l) => l.id !== line.id));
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
    if (this.normalizeUnitId(detail.publicId) !== this.normalizeUnitId(this.productId())) {
      this.error.set(this.i18n.translate('purchaseRequestForm.productLoading'));
      this.addingLine.set(false);
      return;
    }

    const qty = Number(this.draftQty());
    const unitCost = Number(this.draftUnitCost());
    if (!Number.isFinite(qty) || qty <= 0) {
      this.setControlError(this.lineDraft.controls.qty, 'min');
      this.addingLine.set(false);
      return;
    }
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      this.setControlError(this.lineDraft.controls.unitCost, 'min');
      this.addingLine.set(false);
      return;
    }

    const unitId =
      this.normalizeUnitId(this.lineDraft.controls.unitPublicId.value) ||
      this.resolveProductUnitId(detail);
    if (!unitId) {
      this.setControlError(this.lineDraft.controls.unitPublicId, 'required');
      this.addingLine.set(false);
      return;
    }
    const unit = this.findUnit(unitId);
    const unitNames = this.resolveUnitNames(unitId, detail.publicId, unit);
    const amounts = calcLineAmounts(qty, unitCost, this.effectiveTaxRatePercent());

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
      ...amounts,
    };

    this.lines.update((rows) => [...rows, line]);
    this.markDirty();
    this.resetLineDraft();
    this.addingLine.set(false);
  }

  protected focusProductSearch(): void {
    if (!this.canPickProducts()) return;
    queueMicrotask(() => this.productSearchInput?.nativeElement?.focus());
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
    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => {
        this.branchId.set(branchId);
        this.form.patchValue({ warehousePublicId: '' }, { emitEvent: false });
        this.warehousePublicId.set('');
        this.loadWarehousesForBranch(branchId);
        this.markDirty();
      });

    this.form.controls.warehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouseId) => {
        const wasReady = this.canPickProducts();
        this.warehousePublicId.set(warehouseId);
        if (!wasReady && this.canPickProducts()) {
          queueMicrotask(() => this.focusProductSearch());
        }
        this.markDirty();
      });

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.markDirty());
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
        .pipe(
          map((page) => page.items ?? []),
          catchError(() => of([])),
        ),
      reportCtx: this.reportCurrency.ensureContext().pipe(catchError(() => of(undefined))),
      catalog: this.loadProductCatalog(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, units, costCenters, currencies, taxRates, catalog }) => {
        this.branches.set(branches.items ?? []);
        this.units.set(units);
        this.costCenters.set(costCenters);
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
        ...calcLineAmounts(line.qty, line.unitCost, rate),
      })),
    );
  }

  private currentLineTaxes(line: DraftLine) {
    const tax = this.defaultTaxRate();
    if (!this.includeTax() || !tax || line.taxAmount <= 0) {
      return undefined;
    }
    return [
      {
        taxRatePublicId: tax.publicId,
        taxRateSnapshot: tax.rate,
        taxAmount: line.taxAmount,
      },
    ];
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

  private mergeProductBaseUnitsFromList(items: ProductListItemDto[]): void {
    if (items.length === 0) {
      return;
    }
    this.productBaseUnits.update((map) => {
      const next = new Map(map);
      for (const item of items) {
        const productId = this.normalizeUnitId(item.publicId);
        const unitId = this.normalizeUnitId(item.baseUnitPublicId);
        if (!productId || !unitId) {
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

  private applyProductUnitHint(productPublicId: string): void {
    const hint = this.productBaseUnits().get(this.normalizeUnitId(productPublicId));
    if (!hint) {
      return;
    }
    this.ensureUnitInLookup(hint);
    this.lineDraft.patchValue({ unitPublicId: hint.unitId });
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
    const hint = this.productBaseUnits().get(this.normalizeUnitId(productPublicId));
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
    const hint = this.productBaseUnits().get(this.normalizeUnitId(productPublicId));
    if (hint && this.normalizeUnitId(hint.unitId) === this.normalizeUnitId(unitId)) {
      return { nameAr: hint.nameAr || '—', nameEn: hint.nameEn || '—' };
    }
    return { nameAr: '—', nameEn: '—' };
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

  private loadRequest(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (detail) => {
          if (detail.status !== DocumentStatus.Draft) {
            void this.router.navigate(['/app/purchases/requests', publicId]);
            return;
          }
          this.applyDetail(detail);
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private applyDetail(detail: PurchaseRequestDetailDto): void {
    this.requestPublicId.set(detail.publicId);
    this.documentNo.set(detail.documentNo);
    this.rowVersion.set(detail.rowVersion ?? null);
    this.isCreate.set(false);
    this.currencyPublicId.set(detail.currencyPublicId);
    this.currencyCode.set(detail.currencyCode);
    this.includeTax.set(detail.taxAmount > 0);
    this.branchId.set(detail.branchPublicId);
    this.warehousePublicId.set(detail.warehousePublicId);
    this.loadWarehousesForBranch(detail.branchPublicId);

    if (detail.supplierPartnerPublicId) {
      this.selectedSupplier.set({
        publicId: detail.supplierPartnerPublicId,
        code: '',
        partnerType: PartnerType.Supplier,
        nameAr: detail.supplierNameAr ?? '',
        nameEn: detail.supplierNameEn ?? '',
        countryPublicId: null,
        openingBalance: 0,
        openingBalanceType: 1,
        isActive: true,
      });
      const name = this.i18n.lang() === 'en' ? detail.supplierNameEn : detail.supplierNameAr;
      this.supplierSearch.set(name ?? '');
    }

    this.form.patchValue({
      branchPublicId: detail.branchPublicId,
      warehousePublicId: detail.warehousePublicId,
      requestDate: detail.requestDate.slice(0, 10),
      requiredDate: detail.requiredDate?.slice(0, 10) ?? '',
      costCenterPublicId: detail.budgetContext?.costCenterPublicId ?? '',
      notesAr: detail.notesAr ?? '',
      notesEn: detail.notesEn ?? '',
    });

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
          lineTotal: line.lineTotal,
          taxAmount: line.taxAmount,
          netLineTotal: line.netLineTotal,
        };
      }),
    );
    this.isDirty.set(false);
  }

  private loadProductDetail(publicId: string): void {
    this.productDetailLoading.set(true);
    this.productsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.productDetailLoading.set(false)))
      .subscribe({
        next: (detail) => {
          if (this.normalizeUnitId(this.productId()) !== this.normalizeUnitId(detail.publicId)) {
            return;
          }
          this.selectedProductDetail.set(detail);
          const unitId = this.resolveProductUnitId(detail);
          this.lineDraft.patchValue({ unitPublicId: unitId });
          this.ensureUnitInLookupById(unitId, detail.publicId);
          if (detail.purchasePrice != null && detail.purchasePrice > 0) {
            this.draftUnitCost.set(String(detail.purchasePrice));
            this.lineDraft.patchValue({ unitCost: detail.purchasePrice });
          }
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private updateLine(lineId: string, patch: Partial<Pick<DraftLine, 'qty' | 'unitCost' | 'unitPublicId' | 'unitNameAr' | 'unitNameEn'>>): void {
    this.markDirty();
    this.lines.update((rows) =>
      rows.map((l) => {
        if (l.id !== lineId) return l;
        const qty = patch.qty ?? l.qty;
        const unitCost = patch.unitCost ?? l.unitCost;
        const amounts = calcLineAmounts(qty, unitCost, this.effectiveTaxRatePercent());
        return { ...l, ...patch, ...amounts };
      }),
    );
  }

  private buildPayload(): PurchaseRequestDraftPayload {
    const v = this.form.getRawValue();
    const totals = this.totals();
    const supplier = this.selectedSupplier();
    return {
      branchPublicId: v.branchPublicId,
      warehousePublicId: v.warehousePublicId,
      supplierPartnerPublicId: supplier?.publicId ?? null,
      costCenterPublicId: v.costCenterPublicId?.trim() || null,
      currencyPublicId: this.currencyPublicId(),
      requestDate: this.isoDateTime(v.requestDate),
      requiredDate: v.requiredDate ? this.isoDateTime(v.requiredDate) : null,
      notesAr: v.notesAr?.trim() || null,
      notesEn: v.notesEn?.trim() || null,
      exchangeRate: 1,
      subTotal: totals.subTotal,
      discountType: null,
      discountValue: 0,
      discountAmount: 0,
      taxAmount: totals.taxAmount,
      extraAmount: 0,
      netTotal: totals.netTotal,
      rowVersion: this.rowVersion(),
      lines: this.lines().map((l) => ({
        productPublicId: l.productPublicId,
        productVariantPublicId: l.productVariantPublicId,
        unitPublicId: l.unitPublicId,
        qty: l.qty,
        unitCost: l.unitCost,
        lineTotal: l.lineTotal,
        discountAmount: 0,
        taxAmount: l.taxAmount,
        netLineTotal: l.netLineTotal,
        taxes: this.currentLineTaxes(l),
      })),
    };
  }

  private resetLineDraft(): void {
    this.lineDraft.reset({ productPublicId: '', unitPublicId: '', qty: 1, unitCost: 0 });
    this.productSearch.set('');
    this.productId.set('');
    this.selectedProductDetail.set(null);
    this.draftQty.set('1');
    this.draftUnitCost.set('0');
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
    return resolvePurchaseRequestError(err, this.i18n, 'purchaseRequestForm.loadError');
  }
}
