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
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { PartnerListItemDto } from '../../../../core/models/partner.model';
import { PartnerType } from '../../../../core/models/partner.model';
import type { ProductDetailDto } from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import {
  DocumentStatus,
  type SalesQuotationDetailDto,
  type SalesQuotationDraftPayload,
} from '../../../../core/sales/sales-quotation.model';
import {
  authHasSalesQuotationApprovePermission,
  authHasSalesQuotationCreatePermission,
  authHasSalesQuotationEditPermission,
} from '../../../../core/sales/sales-quotation-permissions';
import { resolveSalesQuotationError } from '../../../../core/sales/sales-quotation-error.util';
import { SalesQuotationsService } from '../../../../core/sales/sales-quotations.service';
import {
  filterOpeningBalanceProducts,
  mergeLookupWithListBarcodes,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../../core/products/products.service';
import { productLogoSrc } from '../../../products/product.util';
import { UnitsService } from '../../../../core/units/units.service';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { ReportCurrencyService } from '../../../accounting-reports/report-currency.service';
import { userDefaultCurrencyCode } from '../../../accounting-reports/report-currency.util';
import {
  calcDocumentTotals,
  calcSimpleQuotationLineAmounts,
  defaultQuotationTermsAr,
  defaultQuotationTermsEn,
  formatQuotationDate,
  validUntilFromDays,
  validityDaysFromDates,
} from '../sales-quotation.util';

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const CUSTOMER_SEARCH_DEBOUNCE_MS = 300;
const PRODUCT_CATALOG_PAGE_SIZE = 200;
const DEFAULT_VALIDITY_DAYS = 15;

interface DraftLine {
  id: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productLogoUrl: string | null;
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
}

function newLocalLineId(): string {
  return `local-${crypto.randomUUID()}`;
}

@Component({
  selector: 'app-add-edit-sales-quotation',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe, FormFieldFooterComponent],
  templateUrl: './add-edit-sales-quotation.component.html',
  styleUrls: [
    '../../../inventory/inventory-transfers/_inventory-document-form.scss',
    '../../../inventory/inventory-transfers/add-edit-inventory-transfer/add-edit-inventory-transfer.component.scss',
    '../../_sales-document-form.scss',
    './add-edit-sales-quotation.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditSalesQuotationComponent {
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
  private readonly api = inject(SalesQuotationsService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly reportCurrency = inject(ReportCurrencyService);

  private readonly productSearchRequest = new Subject<string>();
  private readonly customerSearchRequest = new Subject<string>();

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly posting = signal(false);
  protected readonly uploadBusy = signal(false);
  protected readonly addingLine = signal(false);  protected readonly isCreate = signal(true);
  protected readonly quotationPublicId = signal<string | null>(null);
  protected readonly documentNo = signal('');
  protected readonly rowVersion = signal<string | null>(null);
  protected readonly lines = signal<DraftLine[]>([]);
  protected readonly attachments = signal<{ publicId: string; fileName: string; fileSize: number }[]>([]);

  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly currencyPublicId = signal('');
  protected readonly currencyCode = signal('');

  protected readonly productSearch = signal('');
  protected readonly productId = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productCatalogLoading = signal(false);
  protected readonly selectedProductDetail = signal<ProductDetailDto | null>(null);

  protected readonly customerSearch = signal('');
  protected readonly customerPickerOpen = signal(false);
  protected readonly customerOptions = signal<PartnerListItemDto[]>([]);
  protected readonly customerSearchLoading = signal(false);
  protected readonly selectedCustomer = signal<PartnerListItemDto | null>(null);

  protected readonly branchId = signal('');
  protected readonly warehousePublicId = signal('');
  protected readonly showFieldErrors = signal(false);
  private readonly isDirty = signal(false);

  protected readonly draftQty = signal('1');
  protected readonly draftUnitPrice = signal('0');
  private readonly draftUnitPriceTouched = signal(false);

  protected readonly hasUnsavedChanges = computed(() => this.isDirty());
  protected readonly canUploadAttachments = computed(() => Boolean(this.quotationPublicId() && !this.isCreate()));
  protected readonly canApproveSend = computed(() => authHasSalesQuotationApprovePermission(this.auth));

  protected readonly branchFieldErrorKeys: Record<string, string> = {
    required: 'salesQuotationForm.validationBranchRequired',
  };

  protected readonly warehouseFieldErrorKeys: Record<string, string> = {
    required: 'salesQuotationForm.validationWarehouseRequired',
  };

  protected readonly quotationDateErrorKeys: Record<string, string> = {
    required: 'salesQuotationForm.validationQuotationDateRequired',
  };

  protected readonly validityDaysErrorKeys: Record<string, string> = {
    required: 'salesQuotationForm.validationValidityDaysRequired',
    min: 'salesQuotationForm.validationValidityDaysRequired',
  };

  protected readonly exchangeRateErrorKeys: Record<string, string> = {
    required: 'salesQuotationForm.validationExchangeRateRequired',
    min: 'salesQuotationForm.validationExchangeRateRequired',
  };

  protected readonly customerErrorKeys: Record<string, string> = {
    required: 'salesQuotationForm.validationCustomerRequired',
  };

  protected readonly lineDraft = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    unitPublicId: ['', Validators.required],
    qty: [1, [Validators.required, Validators.min(0.0001)]],
    unitPrice: [0, [Validators.required, Validators.min(0)]],
  });

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    quotationDate: [this.todayIso(), Validators.required],
    validityDays: [DEFAULT_VALIDITY_DAYS, [Validators.required, Validators.min(1)]],
    exchangeRate: [1, [Validators.required, Validators.min(0.0001)]],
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

  protected readonly filteredCustomerSuggestions = computed(() => this.customerOptions().slice(0, 20));

  protected readonly canPickProducts = computed(
    () => Boolean(this.branchId().trim() && this.warehousePublicId().trim()),
  );

  protected readonly totals = computed(() => calcDocumentTotals(this.lines()));

  protected readonly totalItems = computed(() => this.lines().length);

  protected readonly computedValidUntil = computed(() => {
    const date = this.form.controls.quotationDate.value;
    const days = this.form.controls.validityDays.value;
    return validUntilFromDays(date, days);
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesQuotationForm.noPermission'), 'add-edit-sales-quotation-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.quotationPublicId.set(pid && !isNew ? pid : null);

    this.auth
      .loadCurrentUser()
      .pipe(
        switchMap(() => (this.isCreate() ? this.reportCurrency.ensureContext() : EMPTY)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (this.currencies().length > 0) {
          this.applyDefaultCurrency(this.currencies());
        }
      });

    this.loadLookups();
    this.setupSearchStreams();
    this.setupFormWatchers();

    if (pid && !isNew) {
      this.loadQuotation(pid);
    } else {
      this.applyDefaultTerms();
      this.loading.set(false);
    }
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasSalesQuotationCreatePermission(this.auth)
      : authHasSalesQuotationEditPermission(this.auth);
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

  protected productOptionLabel(p: OpeningBalanceProductOption): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected customerOptionLabel(p: PartnerListItemDto): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected formatValidUntilLabel(): string {
    return formatQuotationDate(this.computedValidUntil(), this.i18n.lang());
  }

  protected lineProductName(line: DraftLine): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineLogoSrc(line: DraftLine): string | null {
    return productLogoSrc(line.productLogoUrl);
  }

  protected restoreDefaultTerms(): void {
    this.applyDefaultTerms();
    this.markDirty();
  }

  protected cancel(): void {
    void this.router.navigate(['/app/sales/quotations']);
  }

  protected saveDraft(): void {
    this.persistDraft(false);
  }

  protected saveAndApproveSend(): void {
    this.persistDraft(true);
  }

  protected triggerAttachmentUpload(): void {
    this.attachmentInput?.nativeElement?.click();
  }

  protected onAttachmentSelected(event: Event): void {
    const pid = this.quotationPublicId();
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
    this.productPickerOpen.set(value.trim().length > 0);
    if (!value.trim()) this.apiProductHints.set([]);
    this.productSearchRequest.next(value);
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.lineDraft.patchValue({ productPublicId: p.publicId });
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.draftUnitPriceTouched.set(false);
    this.loadProductDetail(p.publicId);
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

  protected onDraftQtyInput(value: string): void {
    this.draftQty.set(value);
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) {
      this.lineDraft.patchValue({ qty: n }, { emitEvent: false });
    }
  }

  protected onDraftUnitPriceInput(value: string): void {
    this.draftUnitPriceTouched.set(true);
    this.draftUnitPrice.set(value);
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) {
      this.lineDraft.patchValue({ unitPrice: n }, { emitEvent: false });
    }
  }

  protected onLineQtyInput(line: DraftLine, raw: string): void {
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) return;
    this.updateLine(line.id, { qty });
  }

  protected onLineUnitPriceInput(line: DraftLine, raw: string): void {
    const unitPrice = Number(raw);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return;
    this.updateLine(line.id, { unitPrice });
  }

  protected onLineQtyBlur(line: DraftLine, raw: string): void {
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) return;
    this.updateLine(line.id, { qty });
  }

  protected onLineUnitPriceBlur(line: DraftLine, raw: string): void {
    const unitPrice = Number(raw);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return;
    this.updateLine(line.id, { unitPrice });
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
    const unitPrice = Number(this.draftUnitPrice());
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      this.addingLine.set(false);
      return;
    }

    const unitId =
      this.normalizeUnitId(this.lineDraft.controls.unitPublicId.value) ||
      this.normalizeUnitId(detail.baseUnitPublicId);
    const unit = this.units().find((u) => this.normalizeUnitId(u.publicId) === unitId);
    const amounts = calcSimpleQuotationLineAmounts(qty, unitPrice);

    const line: DraftLine = {
      id: newLocalLineId(),
      productPublicId: detail.publicId,
      productCode: detail.code,
      productNameAr: detail.nameAr,
      productNameEn: detail.nameEn,
      productLogoUrl: detail.logoUrl,
      productVariantPublicId: null,
      unitPublicId: unitId,
      unitNameAr: unit?.nameAr ?? '',
      unitNameEn: unit?.nameEn ?? '',
      qty,
      unitPrice,
      ...amounts,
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
    if (!this.selectedCustomer()?.publicId) {
      this.error.set(this.i18n.translate('salesQuotationForm.validationCustomerRequired'));
      return;
    }
    if (this.form.invalid) {
      this.revealFieldErrors();
      this.form.markAllAsTouched();
      return;
    }
    if (this.lines().length === 0) {
      this.error.set(this.i18n.translate('salesQuotationForm.needsLines'));
      return;
    }
    if (!this.currencyPublicId()) {
      this.error.set(this.i18n.translate('salesQuotationForm.validationCurrencyRequired'));
      return;
    }

    this.saving.set(true);
    if (thenPost) this.posting.set(true);    const afterSave = (publicId: string) => {
      this.isDirty.set(false);
      this.quotationPublicId.set(publicId);
      if (thenPost) {
        void this.router.navigate(['/app/sales/quotations', publicId], { state: { print: true } });
        return;
      }
      void this.router.navigate(['/app/sales/quotations', publicId]);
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
            this.quotationPublicId.set(publicId);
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

    const pid = this.quotationPublicId();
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

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.markDirty());
  }

  private loadLookups(): void {
    forkJoin({
      branches: this.branchesApi
        .listPaged({ pageNumber: 1, pageSize: 200 })
        .pipe(catchError(() => of({ items: [] as BranchListItemDto[] }))),
      units: this.unitsApi.lookup().pipe(catchError(() => of([]))),
      currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([]))),
      reportCtx: this.reportCurrency.ensureContext().pipe(catchError(() => of(undefined))),
      catalog: this.loadProductCatalog(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, units, currencies, catalog }) => {
        this.branches.set(branches.items ?? []);
        this.units.set(units);
        this.currencies.set(currencies);
        this.productOptions.set(catalog);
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
    if (!preferredCode) return;
    const matched = currencies.find((c) => c.code.trim().toUpperCase() === preferredCode.toUpperCase());
    if (!matched) return;
    this.currencyPublicId.set(matched.publicId);
    this.currencyCode.set(matched.code);
  }

  private loadProductCatalog() {
    return forkJoin({
      lookup: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      list: this.productsApi
        .listPaged({ pageNumber: 1, pageSize: PRODUCT_CATALOG_PAGE_SIZE, includeInactive: false })
        .pipe(
          map((page) => page.items ?? []),
          catchError(() => of([])),
        ),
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

  private loadQuotation(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (detail) => {
          if (detail.status !== DocumentStatus.Draft) {
            void this.router.navigate(['/app/sales/quotations', publicId]);
            return;
          }
          this.applyDetail(detail);
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private applyDetail(detail: SalesQuotationDetailDto): void {
    this.quotationPublicId.set(detail.publicId);
    this.documentNo.set(detail.documentNo);
    this.rowVersion.set(detail.rowVersion ?? null);
    this.isCreate.set(false);
    this.currencyPublicId.set(detail.currencyPublicId);
    this.currencyCode.set(detail.currencyCode);
    this.branchId.set(detail.branchPublicId);
    this.warehousePublicId.set(detail.warehousePublicId);
    this.loadWarehousesForBranch(detail.branchPublicId);
    this.attachments.set(
      detail.attachments.map((a) => ({ publicId: a.publicId, fileName: a.fileName, fileSize: a.fileSize })),
    );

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
    const name = this.i18n.lang() === 'en' ? detail.customerNameEn : detail.customerNameAr;
    this.customerSearch.set(name ?? '');

    this.form.patchValue({
      branchPublicId: detail.branchPublicId,
      warehousePublicId: detail.warehousePublicId,
      quotationDate: detail.quotationDate.slice(0, 10),
      validityDays: validityDaysFromDates(detail.quotationDate, detail.validUntil),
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
        productLogoUrl: null,
        productVariantPublicId: line.productVariantPublicId ?? null,
        unitPublicId: line.unitPublicId,
        unitNameAr: line.unitNameAr,
        unitNameEn: line.unitNameEn,
        qty: line.qty,
        unitPrice: line.unitPrice,
        lineTotal: line.lineTotal,
        discountAmount: 0,
        taxAmount: 0,
        netLineTotal: line.lineTotal,
      })),
    );
    this.loadProductLogosForLines();

    this.isDirty.set(false);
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
        if (!this.draftUnitPriceTouched() && detail.salePrice != null && detail.salePrice > 0) {
          this.draftUnitPrice.set(String(detail.salePrice));
          this.lineDraft.patchValue({ unitPrice: detail.salePrice });
        }
      },
      error: (err) => this.error.set(this.resolveError(err)),
    });
  }

  private loadProductLogosForLines(): void {
    const productIds = [...new Set(this.lines().map((l) => l.productPublicId).filter(Boolean))];
    if (productIds.length === 0) return;

    forkJoin(
      productIds.map((id) =>
        this.productsApi.getByPublicId(id).pipe(
          map((p) => ({ id, logoUrl: p.logoUrl })),
          catchError(() => of({ id, logoUrl: null as string | null })),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((results) => {
        const logos = new Map(results.map((r) => [r.id, r.logoUrl]));
        this.lines.update((rows) =>
          rows.map((l) => ({
            ...l,
            productLogoUrl: logos.get(l.productPublicId) ?? l.productLogoUrl,
          })),
        );
      });
  }

  private updateLine(
    lineId: string,
    patch: Partial<Pick<DraftLine, 'qty' | 'unitPrice'>>,
  ): void {
    this.markDirty();
    this.lines.update((rows) =>
      rows.map((l) => {
        if (l.id !== lineId) return l;
        const qty = patch.qty ?? l.qty;
        const unitPrice = patch.unitPrice ?? l.unitPrice;
        const amounts = calcSimpleQuotationLineAmounts(qty, unitPrice);
        return { ...l, ...patch, ...amounts };
      }),
    );
  }

  private buildPayload(): SalesQuotationDraftPayload {
    const v = this.form.getRawValue();
    const totals = this.totals();
    const customer = this.selectedCustomer()!;
    return {
      branchPublicId: v.branchPublicId,
      warehousePublicId: v.warehousePublicId,
      customerPartnerPublicId: customer.publicId,
      currencyPublicId: this.currencyPublicId(),
      priceListPublicId: null,
      quotationDate: this.isoDateTime(v.quotationDate),
      validUntil: this.computedValidUntil(),
      notesAr: v.notesAr?.trim() || null,
      notesEn: v.notesEn?.trim() || null,
      exchangeRate: v.exchangeRate,
      subTotal: totals.subTotal,
      discountType: null,
      discountValue: 0,
      discountAmount: 0,
      taxAmount: 0,
      extraAmount: 0,
      netTotal: totals.netTotal,
      rowVersion: this.rowVersion(),
      lines: this.lines().map((l) => ({
        productPublicId: l.productPublicId,
        productVariantPublicId: l.productVariantPublicId,
        unitPublicId: l.unitPublicId,
        qty: l.qty,
        unitPrice: l.unitPrice,
        lineTotal: l.lineTotal,
        discountAmount: 0,
        taxAmount: 0,
        netLineTotal: l.netLineTotal,
        lineDiscountType: null,
        lineDiscountValue: 0,
        taxes: undefined,
      })),
    };
  }

  private resetLineDraft(): void {
    this.lineDraft.reset({
      productPublicId: '',
      unitPublicId: '',
      qty: 1,
      unitPrice: 0,
    });
    this.productSearch.set('');
    this.productId.set('');
    this.selectedProductDetail.set(null);
    this.draftQty.set('1');
    this.draftUnitPrice.set('0');
    this.draftUnitPriceTouched.set(false);
  }

  private applyDefaultTerms(): void {
    this.form.patchValue(
      {
        notesAr: defaultQuotationTermsAr(),
        notesEn: defaultQuotationTermsEn(),
      },
      { emitEvent: false },
    );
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

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private isoDateTime(dateOnly: string): string {
    return `${dateOnly}T12:00:00Z`;
  }

  private resolveError(err: unknown): string {
    return resolveSalesQuotationError(err, this.i18n, 'salesQuotationForm.loadError');
  }
}
