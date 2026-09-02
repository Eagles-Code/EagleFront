import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
import { InventorySerialStatus } from '../../../core/inventory/inventory-serial.model';
import { InventorySerialsService } from '../../../core/inventory/inventory-serials.service';
import { SerialLookupService } from '../../../core/inventory/serial-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { SerialVerifyPanelComponent } from '../../../shared/serial-verify-panel/serial-verify-panel.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import { PartnerType, type PartnerListItemDto } from '../../../core/models/partner.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { authHasMaintenanceWorkOrderCreatePermission } from '../../../core/maintenance/maintenance-work-order-permissions';
import type { SerialInventoryTimelineItemDto } from '../../../core/inventory/inventory-serial.model';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import {
  filterOpeningBalanceProducts,
  findExactOpeningBalanceProduct,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../core/products/products.service';
import { PartnersService } from '../../../core/partners/partners.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { resolveMaintenanceWorkOrderError } from '../work-orders/work-order-error.util';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import { formatWorkOrderDate } from '../work-orders/work-order.util';

const CUSTOMER_SEARCH_DEBOUNCE_MS = 300;
const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const SERIAL_VERIFY_DEBOUNCE_MS = 400;

@Component({
  selector: 'app-work-order-create',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, FormFieldFooterComponent, SerialVerifyPanelComponent,
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './work-order-create.component.html',
  styleUrl: './work-order-create.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkOrderCreateComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly serialsApi = inject(InventorySerialsService);
  private readonly serialLookup = inject(SerialLookupService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly partnersApi = inject(PartnersService);
  private readonly productsApi = inject(ProductsService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly customerSearchRequest = new Subject<string>();
  private readonly productSearchRequest = new Subject<string>();
  private readonly serialVerifyRequest = new Subject<void>();
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly verifying = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly costCenterOptions = signal<CostCenterLookupDto[]>([]);
  protected readonly customerOptions = signal<PartnerListItemDto[]>([]);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly customerSearch = signal('');
  protected readonly customerId = signal('');
  protected readonly customerPickerOpen = signal(false);
  protected readonly customerSearchLoading = signal(false);
  protected readonly productSearch = signal('');
  protected readonly productId = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly productCatalogLoading = signal(false);
  protected readonly serialTimeline = signal<SerialInventoryTimelineItemDto[]>([]);
  protected readonly openWorkOrderWarning = signal<string | null>(null);
  protected readonly serialInStockWarning = signal<string | null>(null);
  protected readonly verifyMessage = signal<string | null>(null);

  protected readonly serialLookupKey = signal<string | null>(null);
  protected readonly serialLookupParams = signal<Record<string, string>>({});
  protected readonly serialLookupVariant = signal<'info' | 'ok' | 'warn'>('info');

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    customerPartnerPublicId: ['', Validators.required],
    currencyPublicId: ['', Validators.required],
    deviceProductPublicId: ['', Validators.required],
    serialNo: ['', Validators.required],
    costCenterPublicId: [''],
    notesAr: [''],
    notesEn: [''],
  });

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.productSearch().trim();
    if (!q) {
      return [];
    }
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

  protected readonly canCreate = computed(() => authHasMaintenanceWorkOrderCreatePermission(this.auth));

  constructor() {
    effect(() => {
      if (!this.canCreate()) {
        toastPermissionWarning(this.toast, this.i18n.translate('maintenanceWorkOrderForm.noPermission'), 'work-order-create-perm-0');
      }
    });

    if (!this.canCreate()) {
      this.loading.set(false);
      return;
    }

    forkJoin({
      branches: this.branchLookup.getLookup().pipe(catchError(() => of([]))),
      products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([]))),
      costCenters: this.costCentersApi.lookup().pipe(catchError(() => of([] as CostCenterLookupDto[]))),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, products, currencies, costCenters }) => {
        this.branches.set(branches);
        this.productOptions.set(products.map((p) => toOpeningBalanceProductOption(p)));
        this.currencies.set(currencies);
        this.costCenterOptions.set(costCenters);
        const base =
          this.reportCurrency.resolveDefaultCurrency(currencies) ??
          currencies[0] ??
          null;
        if (base) {
          this.form.patchValue({ currencyPublicId: base.publicId });
        }
      });

    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => {
        this.form.patchValue({ warehousePublicId: '' }, { emitEvent: false });
        this.loadWarehousesForBranch(branchId);
      });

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

    // Auto-verify the device serial (inventory + open work order) once a product and serial exist.
    this.serialVerifyRequest
      .pipe(
        debounceTime(SERIAL_VERIFY_DEBOUNCE_MS),
        switchMap(() => {
          const productId = this.productId() || this.form.controls.deviceProductPublicId.value;
          const serialNo = this.form.controls.serialNo.value.trim();
          this.openWorkOrderWarning.set(null);
          this.serialInStockWarning.set(null);
          this.verifyMessage.set(null);
          this.serialLookupKey.set(null);
          this.serialLookupParams.set({});
          this.serialLookupVariant.set('info');
          this.serialTimeline.set([]);
          if (!productId || !serialNo) {
            this.verifying.set(false);
            return EMPTY;
          }
          this.verifying.set(true);
          return forkJoin({
            open: this.api.getOpenBySerial(productId, serialNo).pipe(catchError(() => of(null))),
            timeline: this.serialsApi.getTimeline(productId, serialNo).pipe(catchError(() => of([]))),
            lookup: this.serialLookup.lookup(serialNo, { productPublicId: productId }).pipe(catchError(() => of(null))),
          }).pipe(finalize(() => this.verifying.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ open, timeline, lookup }) => {
        this.serialTimeline.set(timeline);
        const inStock = lookup?.exactMatches.some((row) => row.status === InventorySerialStatus.InStock) ?? false;
        if (lookup) {
          if (lookup.found && lookup.exactMatch) {
            const statusKey =
              lookup.exactMatch.status === InventorySerialStatus.ReturnedForService
                ? 'inventorySerialManagement.statusReturnedForService'
                : lookup.exactMatch.status === InventorySerialStatus.Sold
                  ? 'inventorySerialManagement.statusSold'
                  : 'inventorySerialManagement.statusInStock';
            this.serialLookupKey.set('serialLookup.found');
            this.serialLookupParams.set({ status: this.i18n.translate(statusKey) });
            this.serialLookupVariant.set('ok');
          } else {
            this.serialLookupKey.set('serialLookup.notFound');
            this.serialLookupParams.set({});
            this.serialLookupVariant.set('info');
          }
        }
        if (inStock) {
          this.serialLookupKey.set('serialLookup.inStockRejected');
          this.serialLookupParams.set({});
          this.serialLookupVariant.set('warn');
          this.serialInStockWarning.set(
            this.i18n.translate('maintenanceWorkOrderForm.serialInStockRejected'),
          );
          return;
        }
        if (open?.workOrderNo) {
          this.openWorkOrderWarning.set(
            this.i18n.translate('maintenanceWorkOrderForm.openWorkOrderExists', {
              workOrderNo: open.workOrderNo,
            }),
          );
        } else {
          this.verifyMessage.set(this.i18n.translate('maintenanceWorkOrderForm.verifySuccess'));
        }
      });

    this.form.controls.serialNo.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.serialVerifyRequest.next());
  }

  protected branchLabel(b: BranchLookupItem): string {
    const name = this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
    return `${name} (${b.code})`;
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected currencyLabel(c: CodeLookupItem): string {
    const name = this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
    return `${name} (${c.code})`;
  }

  protected customerOptionLabel(p: PartnerListItemDto): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected productOptionLabel(p: OpeningBalanceProductOption): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected timelineTitle(item: SerialInventoryTimelineItemDto): string {
    return this.i18n.lang() === 'en' ? item.titleEn : item.titleAr;
  }

  protected formatDate(dateLike: string): string {
    return formatWorkOrderDate(this.i18n, dateLike);
  }

  protected onCustomerSearchInput(value: string): void {
    this.customerSearch.set(value);
    this.customerId.set('');
    this.form.patchValue({ customerPartnerPublicId: '' });
    this.customerPickerOpen.set(value.trim().length > 0);
    this.customerSearchRequest.next(value);
  }

  protected onCustomerSearchBlur(): void {
    queueMicrotask(() => this.customerPickerOpen.set(false));
  }

  protected selectCustomer(p: PartnerListItemDto): void {
    this.customerId.set(p.publicId);
    this.form.patchValue({ customerPartnerPublicId: p.publicId });
    this.customerSearch.set(this.customerOptionLabel(p));
    this.customerPickerOpen.set(false);
    this.customerOptions.set([]);
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productId.set('');
    this.form.patchValue({ deviceProductPublicId: '' });
    this.productPickerOpen.set(value.trim().length > 0);
    this.serialTimeline.set([]);
    this.openWorkOrderWarning.set(null);
    this.serialInStockWarning.set(null);
    this.verifyMessage.set(null);
    this.productSearchRequest.next(value);
  }

  protected onProductSearchBlur(): void {
    queueMicrotask(() => this.productPickerOpen.set(false));
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.form.patchValue({ deviceProductPublicId: p.publicId });
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.apiProductHints.set([]);
    this.serialTimeline.set([]);
    this.openWorkOrderWarning.set(null);
    this.serialInStockWarning.set(null);
    this.verifyMessage.set(null);
    // Re-run verification in case a serial was already entered before picking the product.
    this.serialVerifyRequest.next();
  }

  protected save(): void {
    if (!this.canCreate()) {
      return;
    }
    if (!this.customerId() && this.customerSearch().trim()) {
      const exact = this.customerOptions().find(
        (c) => this.customerOptionLabel(c).toLowerCase() === this.customerSearch().trim().toLowerCase(),
      );
      if (exact) {
        this.selectCustomer(exact);
      }
    }
    if (!this.productId() && this.productSearch().trim()) {
      const exact =
        findExactOpeningBalanceProduct(this.productOptions(), this.productSearch()) ??
        findExactOpeningBalanceProduct(this.apiProductHints(), this.productSearch());
      if (exact) {
        this.selectProduct(exact);
      }
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      return;
    }
    if (this.openWorkOrderWarning() || this.serialInStockWarning()) {
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.api
      .create({
        branchPublicId: v.branchPublicId,
        warehousePublicId: v.warehousePublicId,
        customerPartnerPublicId: v.customerPartnerPublicId,
        currencyPublicId: v.currencyPublicId,
        deviceProductPublicId: v.deviceProductPublicId,
        serialNo: v.serialNo.trim(),
        costCenterPublicId: v.costCenterPublicId?.trim() || null,
        notesAr: v.notesAr.trim() || null,
        notesEn: v.notesEn.trim() || null,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (publicId) => void this.router.navigate(['/app/maintenance/work-orders', publicId]),
        error: (err) => this.error.set(resolveMaintenanceWorkOrderError(err, this.i18n)),
      });
  }

  private loadWarehousesForBranch(branchPublicId: string): void {
    if (!branchPublicId?.trim()) {
      this.warehouses.set([]);
      return;
    }
    this.warehousesApi
      .lookup({ branchPublicId, includeInactive: false })
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => {
        this.warehouses.set(items);
        const defaultWarehouse = items[0];
        if (defaultWarehouse) {
          this.form.patchValue({ warehousePublicId: defaultWarehouse.publicId }, { emitEvent: false });
        }
      });
  }
}
