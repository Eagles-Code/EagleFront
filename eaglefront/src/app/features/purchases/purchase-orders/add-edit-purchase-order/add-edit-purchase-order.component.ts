import { createToastSuccessSignal, createToastErrorSignal } from '../../../../core/ui/transient-message.util';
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
import { TaxRatesService } from '../../../../core/tax-rates/tax-rates.service';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import type { CostCenterLookupDto } from '../../../../core/models/cost-center.model';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { PartnerListItemDto } from '../../../../core/models/partner.model';
import { PartnerType } from '../../../../core/models/partner.model';
import type { ProductDetailDto } from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import {
  DocumentStatus,
  type PurchaseOrderDetailDto,
  type PurchaseOrderDraftPayload,
} from '../../../../core/purchases/purchase-order.model';
import {
  authHasPurchaseOrderApprovePermission,
  authHasPurchaseOrderCreatePermission,
  authHasPurchaseOrderEditPermission,
} from '../../../../core/purchases/purchase-order-permissions';
import { resolvePurchaseOrderError } from '../../../../core/purchases/purchase-order-error.util';
import { PurchaseOrdersService } from '../../../../core/purchases/purchase-orders.service';
import {
  ApprovalStatus,
  DocumentStatus as PurchaseRequestDocumentStatus,
  type PurchaseRequestDetailDto,
  type PurchaseRequestListItemDto,
} from '../../../../core/purchases/purchase-request.model';
import { PurchaseRequestsService } from '../../../../core/purchases/purchase-requests.service';
import {
  filterOpeningBalanceProducts,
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
import {
  calcDocumentTotals,
  calcPurchaseOrderLineAmounts,
  resolveDefaultTaxRate,
  type PurchaseOrderDefaultTaxRate,
} from '../purchase-order.util';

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
  /** Set when the line was copied from a linked purchase request. */
  fromPurchaseRequest?: boolean;
}

function newLocalLineId(): string {
  return `local-${crypto.randomUUID()}`;
}

@Component({
  selector: 'app-add-edit-purchase-order',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe, FormFieldFooterComponent],
  templateUrl: './add-edit-purchase-order.component.html',
  styleUrls: [
    '../../../inventory/inventory-transfers/_inventory-document-form.scss',
    '../../../inventory/inventory-transfers/add-edit-inventory-transfer/add-edit-inventory-transfer.component.scss',
    './add-edit-purchase-order.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditPurchaseOrderComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild('productSearchInput') private productSearchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('attachmentInput') private attachmentInput?: ElementRef<HTMLInputElement>;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseOrdersService);
  private readonly purchaseRequestsApi = inject(PurchaseRequestsService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly taxRatesApi = inject(TaxRatesService);
  private readonly reportCurrency = inject(ReportCurrencyService);

  private readonly productSearchRequest = new Subject<string>();
  private readonly supplierSearchRequest = new Subject<string>();

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly posting = signal(false);
  protected readonly uploadBusy = signal(false);
  protected readonly addingLine = signal(false);  protected readonly isCreate = signal(true);
  protected readonly orderPublicId = signal<string | null>(null);
  protected readonly documentNo = signal('');
  protected readonly rowVersion = signal<string | null>(null);
  protected readonly lines = signal<DraftLine[]>([]);
  protected readonly attachments = signal<{ publicId: string; fileName: string; fileSize: number }[]>([]);

  protected readonly loadingPurchaseRequest = signal(false);
  protected readonly linkedPurchaseRequestPublicId = signal<string | null>(null);
  protected readonly linkedPurchaseRequestDocumentNo = signal('');

  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly eligiblePurchaseRequests = signal<PurchaseRequestListItemDto[]>([]);
  protected readonly currencyPublicId = signal('');
  protected readonly currencyCode = signal('');
  protected readonly includeTax = signal(false);
  protected readonly defaultTaxRate = signal<PurchaseOrderDefaultTaxRate | null>(null);

  protected readonly effectiveTaxRatePercent = computed(() =>
    this.includeTax() ? (this.defaultTaxRate()?.rate ?? 0) : 0,
  );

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
  private skipPurchaseRequestLoad = false;
  private pendingQueryPurchaseRequestId: string | null = null;

  protected readonly draftQty = signal('1');
  protected readonly draftUnitCost = signal('0');
  protected readonly draftDiscount = signal('0');

  protected readonly hasUnsavedChanges = computed(() => this.isDirty());
  protected readonly canUploadAttachments = computed(() => Boolean(this.orderPublicId() && !this.isCreate()));
  protected readonly canPostOrder = computed(() => authHasPurchaseOrderApprovePermission(this.auth));
  protected readonly isLinkedToPurchaseRequest = computed(() =>
    Boolean(this.linkedPurchaseRequestPublicId()?.trim()),
  );
  protected readonly headerFieldsLocked = computed(() => this.isLinkedToPurchaseRequest());
  protected readonly lineFieldsLocked = computed(() => this.isLinkedToPurchaseRequest());

  protected readonly branchFieldErrorKeys: Record<string, string> = {
    required: 'purchaseOrderForm.validationBranchRequired',
  };

  protected readonly warehouseFieldErrorKeys: Record<string, string> = {
    required: 'purchaseOrderForm.validationWarehouseRequired',
  };

  protected readonly orderDateErrorKeys: Record<string, string> = {
    required: 'purchaseOrderForm.validationOrderDateRequired',
  };

  protected readonly exchangeRateErrorKeys: Record<string, string> = {
    required: 'purchaseOrderForm.validationExchangeRateRequired',
    min: 'purchaseOrderForm.validationExchangeRateRequired',
  };

  protected readonly supplierErrorKeys: Record<string, string> = {
    required: 'purchaseOrderForm.validationSupplierRequired',
  };

  protected readonly lineDraftProductErrorKeys: Record<string, string> = {
    required: 'purchaseOrderForm.errorProductRequired',
    notFound: 'purchaseOrderForm.productSearchEmpty',
  };

  protected readonly lineDraftQtyErrorKeys: Record<string, string> = {
    min: 'purchaseOrderForm.invalidQty',
    required: 'purchaseOrderForm.invalidQty',
  };

  protected readonly lineDraftUnitCostErrorKeys: Record<string, string> = {
    min: 'purchaseOrderForm.invalidUnitCost',
    required: 'purchaseOrderForm.invalidUnitCost',
  };

  protected readonly lineDraft = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    unitPublicId: ['', Validators.required],
    qty: [1, [Validators.required, Validators.min(0.0001)]],
    unitCost: [0, [Validators.required, Validators.min(0)]],
    discountAmount: [0, [Validators.min(0)]],
  });

  protected readonly form = this.fb.nonNullable.group({
    purchaseRequestPublicId: [''],
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    orderDate: [this.todayIso(), Validators.required],
    expectedDeliveryDate: [''],
    exchangeRate: [1, [Validators.required, Validators.min(0.0001)]],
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
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseOrderForm.noPermission'), 'add-edit-purchase-order-perm-0');
      }
      if (this.loadingPurchaseRequest()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseOrderForm.loadingPurchaseRequest'), 'add-edit-purchase-order-perm-1');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.orderPublicId.set(pid && !isNew ? pid : null);

    this.auth.loadCurrentUser().pipe(
      switchMap(() => {
        if (!this.isCreate() || this.isLinkedToPurchaseRequest()) {
          return EMPTY;
        }
        return this.reportCurrency.ensureContext();
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => {
      if (this.currencies().length > 0) {
        this.applyDefaultCurrency(this.currencies());
      }
    });
    this.loadLookups();
    this.setupSearchStreams();
    this.setupFormWatchers();

    if (pid && !isNew) {
      this.loadOrder(pid);
    } else {
      this.loading.set(false);
      const queryPrId = this.route.snapshot.queryParamMap.get('purchaseRequestId')?.trim();
      if (queryPrId) {
        this.pendingQueryPurchaseRequestId = queryPrId;
      }
    }
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasPurchaseOrderCreatePermission(this.auth)
      : authHasPurchaseOrderEditPermission(this.auth);
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected purchaseRequestLabel(pr: PurchaseRequestListItemDto): string {
    const supplier = this.i18n.lang() === 'en' ? pr.supplierNameEn : pr.supplierNameAr;
    return `#${pr.documentNo}${supplier ? ` — ${supplier}` : ''}`;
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
    const match = this.currencies().find((c) => c.publicId === this.currencyPublicId());
    if (match) {
      return this.currencyLabel(match);
    }
    const code = this.currencyCode().trim() || this.reportCurrency.defaultCurrencyCode()?.trim() || '';
    return code ? this.reportCurrency.currencyLabel(code, this.i18n.lang()) : '—';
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
    void this.router.navigate(['/app/purchases/orders']);
  }

  protected saveDraft(): void {
    this.persistDraft(false);
  }

  protected saveAndPost(): void {
    this.persistDraft(true);
  }

  protected onIncludeTaxChange(enabled: boolean): void {
    if (this.headerFieldsLocked()) return;
    this.includeTax.set(enabled);
    this.recalcAllLines();
    this.markDirty();
  }

  protected triggerAttachmentUpload(): void {
    this.attachmentInput?.nativeElement?.click();
  }

  protected onAttachmentSelected(event: Event): void {
    const pid = this.orderPublicId();
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!pid || !file || !this.canUploadAttachments()) return;

    this.uploadBusy.set(true);    this.api
      .uploadAttachment(pid, file, file.name)
      .pipe(finalize(() => this.uploadBusy.set(false)))
      .subscribe({
        next: () => this.reloadAttachments(pid),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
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
    if (this.headerFieldsLocked()) return;
    this.supplierSearch.set(value);
    this.supplierPickerOpen.set(true);
    this.supplierSearchRequest.next(value);
  }

  protected selectSupplier(p: PartnerListItemDto): void {
    if (this.headerFieldsLocked()) return;
    this.selectedSupplier.set(p);
    this.supplierSearch.set(this.supplierOptionLabel(p));
    this.supplierPickerOpen.set(false);
    this.markDirty();
  }

  protected clearSupplier(): void {
    if (this.headerFieldsLocked()) return;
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
    if (this.lineFieldsLocked()) return;
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) return;
    this.updateLine(line.id, { qty });
  }

  protected onLineUnitCostBlur(line: DraftLine, raw: string): void {
    if (this.lineFieldsLocked()) return;
    const unitCost = Number(raw);
    if (!Number.isFinite(unitCost) || unitCost < 0) return;
    this.updateLine(line.id, { unitCost });
  }

  protected onLineDiscountBlur(line: DraftLine, raw: string): void {
    if (this.lineFieldsLocked()) return;
    const discountAmount = Number(raw);
    if (!Number.isFinite(discountAmount) || discountAmount < 0) return;
    this.updateLine(line.id, { discountAmount });
  }

  protected onLineUnitChange(line: DraftLine, unitPublicId: string): void {
    if (this.lineFieldsLocked()) return;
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

    const qty = Number(this.draftQty());
    const unitCost = Number(this.draftUnitCost());
    const discountAmount = Number(this.draftDiscount()) || 0;
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
      this.addingLine.set(false);
      return;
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
      fromPurchaseRequest: false,
    };

    this.lines.update((rows) => [...rows, line]);
    this.markDirty();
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
      this.error.set(this.i18n.translate('purchaseOrderForm.validationSupplierRequired'));
      return;
    }
    if (this.form.invalid) {
      this.revealFieldErrors();
      this.form.markAllAsTouched();
      return;
    }
    if (this.lines().length === 0) {
      this.error.set(this.i18n.translate('purchaseOrderForm.needsLines'));
      return;
    }
    if (!this.currencyPublicId()) {
      this.error.set(this.i18n.translate('purchaseOrderForm.validationCurrencyRequired'));
      return;
    }

    this.saving.set(true);
    if (thenPost) this.posting.set(true);    const afterSave = (publicId: string) => {
      this.isDirty.set(false);
      this.orderPublicId.set(publicId);
      if (thenPost) {
        void this.router.navigate(['/app/purchases/orders', publicId], { state: { print: true } });
        return;
      }
      void this.router.navigate(['/app/purchases/orders']);
    };

    const finalizeSave = () => {
      this.saving.set(false);
      this.posting.set(false);
    };

    if (this.isCreate()) {
      this.api
        .createDraft(this.buildPayload())
        .pipe(
          switchMap((publicId) => {
            this.orderPublicId.set(publicId);
            return thenPost ? this.api.post(publicId).pipe(map(() => publicId)) : of(publicId);
          }),
          finalize(finalizeSave),
        )
        .subscribe({
          next: afterSave,
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }

    const pid = this.orderPublicId();
    if (!pid) {
      finalizeSave();
      return;
    }

    this.api
      .updateDraft(pid, this.buildPayload())
      .pipe(
        switchMap(() => (thenPost ? this.api.post(pid).pipe(map(() => pid)) : of(pid))),
        finalize(finalizeSave),
      )
      .subscribe({
        next: afterSave,
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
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
        this.form.patchValue({ warehousePublicId: '' }, { emitEvent: false });
        this.warehousePublicId.set('');
        this.loadWarehousesForBranch(branchId);
        this.markDirty();
      });

    this.form.controls.warehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouseId) => {
        this.warehousePublicId.set(warehouseId);
        this.markDirty();
      });

    this.form.controls.purchaseRequestPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((prId) => {
        if (this.skipPurchaseRequestLoad) return;
        const trimmed = prId?.trim() ?? '';
        if (!trimmed || trimmed === this.linkedPurchaseRequestPublicId()) return;
        this.loadAndApplyPurchaseRequest(trimmed);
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
        .pipe(map((page) => page.items ?? []), catchError(() => of([]))),
      eligibleRequests: this.purchaseRequestsApi
        .listPaged({ pageNumber: 1, pageSize: 200, eligibleForOrder: true })
        .pipe(map((page) => page.items ?? []), catchError(() => of([]))),
      reportCtx: this.reportCurrency.ensureContext().pipe(catchError(() => of(undefined))),
      catalog: this.loadProductCatalog(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, units, costCenters, currencies, taxRates, eligibleRequests, catalog }) => {
        this.branches.set(branches.items ?? []);
        this.units.set(units);
        this.costCenters.set(costCenters);
        this.currencies.set(currencies);
        this.eligiblePurchaseRequests.set(eligibleRequests);
        this.productOptions.set(catalog);
        this.defaultTaxRate.set(resolveDefaultTaxRate(taxRates));
        if (this.isCreate() && !this.isLinkedToPurchaseRequest()) {
          this.applyDefaultCurrency(currencies);
        }
        const pendingPrId = this.pendingQueryPurchaseRequestId;
        if (pendingPrId) {
          this.pendingQueryPurchaseRequestId = null;
          this.skipPurchaseRequestLoad = true;
          this.form.patchValue({ purchaseRequestPublicId: pendingPrId }, { emitEvent: false });
          this.skipPurchaseRequestLoad = false;
          this.loadAndApplyPurchaseRequest(pendingPrId);
        }
      });
  }

  private applyDefaultCurrency(currencies: CodeLookupItem[]): void {
    const preferredCode =
      userDefaultCurrencyCode(this.auth.user())?.trim() ||
      this.reportCurrency.defaultCurrencyCode()?.trim() ||
      '';
    if (!preferredCode) {
      return;
    }
    const matched = currencies.find((c) => c.code.trim().toUpperCase() === preferredCode.toUpperCase());
    if (!matched) {
      return;
    }
    this.currencyPublicId.set(matched.publicId);
    this.currencyCode.set(matched.code);
  }

  private recalcAllLines(): void {
    const rate = this.effectiveTaxRatePercent();
    this.lines.update((rows) =>
      rows.map((line) => ({
        ...line,
        ...calcPurchaseOrderLineAmounts(line.qty, line.unitCost, line.discountAmount, rate),
      })),
    );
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

  private loadOrder(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (detail) => {
          if (detail.status !== DocumentStatus.Draft) {
            void this.router.navigate(['/app/purchases/orders', publicId]);
            return;
          }
          this.applyDetail(detail);
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private applyDetail(detail: PurchaseOrderDetailDto): void {
    this.orderPublicId.set(detail.publicId);
    this.documentNo.set(detail.documentNo);
    this.rowVersion.set(detail.rowVersion ?? null);
    this.isCreate.set(false);
    this.currencyPublicId.set(detail.currencyPublicId);
    this.currencyCode.set(detail.currencyCode);
    this.includeTax.set(detail.taxAmount > 0);
    this.branchId.set(detail.branchPublicId);
    this.warehousePublicId.set(detail.warehousePublicId);
    this.loadWarehousesForBranch(detail.branchPublicId);
    this.attachments.set(
      detail.attachments.map((a) => ({ publicId: a.publicId, fileName: a.fileName, fileSize: a.fileSize })),
    );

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
      purchaseRequestPublicId: detail.purchaseRequestPublicId ?? '',
      branchPublicId: detail.branchPublicId,
      warehousePublicId: detail.warehousePublicId,
      orderDate: detail.orderDate.slice(0, 10),
      expectedDeliveryDate: detail.expectedDeliveryDate?.slice(0, 10) ?? '',
      exchangeRate: detail.exchangeRate,
      costCenterPublicId: detail.costCenterPublicId ?? '',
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
        fromPurchaseRequest: Boolean(detail.purchaseRequestPublicId),
      })),
    );

    if (detail.purchaseRequestPublicId) {
      this.linkedPurchaseRequestPublicId.set(detail.purchaseRequestPublicId);
      this.linkedPurchaseRequestDocumentNo.set(detail.purchaseRequestDocumentNo ?? '');
      this.ensurePurchaseRequestInList(detail.purchaseRequestPublicId, detail.purchaseRequestDocumentNo);
      this.lockHeaderFields();
    } else {
      this.unlockHeaderFields();
    }

    this.isDirty.set(false);
  }

  private loadAndApplyPurchaseRequest(publicId: string): void {
    this.loadingPurchaseRequest.set(true);    this.purchaseRequestsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loadingPurchaseRequest.set(false)))
      .subscribe({
        next: (detail) => {
          this.linkedPurchaseRequestPublicId.set(detail.publicId);
          this.linkedPurchaseRequestDocumentNo.set(detail.documentNo);
          this.ensurePurchaseRequestInList(detail.publicId, detail.documentNo);
          this.applyPurchaseRequestDetail(detail);
          this.lockHeaderFields();
          this.markDirty();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private applyPurchaseRequestDetail(detail: PurchaseRequestDetailDto): void {
    this.skipPurchaseRequestLoad = true;
    this.branchId.set(detail.branchPublicId);
    this.warehousePublicId.set(detail.warehousePublicId);
    this.loadWarehousesForBranch(detail.branchPublicId);
    this.currencyPublicId.set(detail.currencyPublicId);
    this.currencyCode.set(detail.currencyCode);
    this.includeTax.set(detail.taxAmount > 0);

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
      const supplierName =
        this.i18n.lang() === 'en' ? detail.supplierNameEn : detail.supplierNameAr;
      this.supplierSearch.set(supplierName ?? '');
    } else {
      this.selectedSupplier.set(null);
      this.supplierSearch.set('');
    }

    this.form.patchValue(
      {
        purchaseRequestPublicId: detail.publicId,
        branchPublicId: detail.branchPublicId,
        warehousePublicId: detail.warehousePublicId,
        orderDate: detail.requestDate.slice(0, 10),
        expectedDeliveryDate: detail.requiredDate?.slice(0, 10) ?? '',
        exchangeRate: detail.exchangeRate > 0 ? detail.exchangeRate : 1,
        costCenterPublicId: detail.budgetContext?.costCenterPublicId ?? '',
        notesAr: detail.notesAr ?? '',
        notesEn: detail.notesEn ?? '',
      },
      { emitEvent: false },
    );
    this.skipPurchaseRequestLoad = false;

    this.lines.set(
      detail.lines.map((line) => ({
        id: newLocalLineId(),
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
        discountAmount: 0,
        lineTotal: line.lineTotal,
        taxAmount: line.taxAmount,
        netLineTotal: line.netLineTotal,
        fromPurchaseRequest: true,
      })),
    );
  }

  private ensurePurchaseRequestInList(publicId: string, documentNo?: string | null): void {
    const exists = this.eligiblePurchaseRequests().some((pr) => pr.publicId === publicId);
    if (exists) return;
    this.eligiblePurchaseRequests.update((rows) => [
      ...rows,
      {
        publicId,
        documentNo: documentNo ?? publicId,
        requestDate: '',
        branchPublicId: '',
        branchNameAr: '',
        branchNameEn: '',
        supplierNameAr: null,
        supplierNameEn: null,
        netTotal: 0,
        currencyCode: '',
        status: PurchaseRequestDocumentStatus.Approved,
        approvalStatus: ApprovalStatus.Approved,
        lineCount: 0,
      },
    ]);
  }

  private lockHeaderFields(): void {
    this.form.controls.purchaseRequestPublicId.disable({ emitEvent: false });
    this.form.controls.branchPublicId.disable({ emitEvent: false });
    this.form.controls.warehousePublicId.disable({ emitEvent: false });
    this.form.controls.orderDate.disable({ emitEvent: false });
    this.form.controls.exchangeRate.disable({ emitEvent: false });
    this.form.controls.expectedDeliveryDate.enable({ emitEvent: false });
    this.form.controls.notesAr.enable({ emitEvent: false });
    this.form.controls.notesEn.enable({ emitEvent: false });
  }

  private unlockHeaderFields(): void {
    this.linkedPurchaseRequestPublicId.set(null);
    this.linkedPurchaseRequestDocumentNo.set('');
    this.form.controls.purchaseRequestPublicId.enable({ emitEvent: false });
    this.form.controls.branchPublicId.enable({ emitEvent: false });
    this.form.controls.warehousePublicId.enable({ emitEvent: false });
    this.form.controls.orderDate.enable({ emitEvent: false });
    this.form.controls.expectedDeliveryDate.enable({ emitEvent: false });
    this.form.controls.exchangeRate.enable({ emitEvent: false });
    this.form.controls.notesAr.enable({ emitEvent: false });
    this.form.controls.notesEn.enable({ emitEvent: false });
  }

  private reloadAttachments(publicId: string): void {
    this.api.getByPublicId(publicId).subscribe({
      next: (detail) =>
        this.attachments.set(
          detail.attachments.map((a) => ({ publicId: a.publicId, fileName: a.fileName, fileSize: a.fileSize })),
        ),
      error: (err) => this.error.set(this.resolveError(err)),
    });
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
      Pick<DraftLine, 'qty' | 'unitCost' | 'discountAmount' | 'unitPublicId' | 'unitNameAr' | 'unitNameEn'>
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
  }

  private buildPayload(): PurchaseOrderDraftPayload {
    const v = this.form.getRawValue();
    const totals = this.totals();
    const supplier = this.selectedSupplier()!;
    return {
      purchaseRequestPublicId: v.purchaseRequestPublicId?.trim() || null,
      branchPublicId: v.branchPublicId,
      warehousePublicId: v.warehousePublicId,
      supplierPartnerPublicId: supplier.publicId,
      currencyPublicId: this.currencyPublicId(),
      orderDate: this.isoDateTime(v.orderDate),
      expectedDeliveryDate: v.expectedDeliveryDate ? this.isoDateTime(v.expectedDeliveryDate) : null,
      notesAr: v.notesAr?.trim() || null,
      notesEn: v.notesEn?.trim() || null,
      costCenterPublicId: v.costCenterPublicId?.trim() || null,
      exchangeRate: v.exchangeRate,
      subTotal: totals.subTotal,
      discountType: null,
      discountValue: 0,
      discountAmount: totals.discountAmount,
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
        discountAmount: l.discountAmount,
        taxAmount: l.taxAmount,
        netLineTotal: l.netLineTotal,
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
    return resolvePurchaseOrderError(err, this.i18n, 'purchaseOrderForm.loadError');
  }
}
