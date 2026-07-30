import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest, forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { authHasInventoryBalanceViewPermission } from '../../../core/inventory/inventory-balance-permissions';
import { ProductInventorySnapshotService } from '../../../core/inventory/product-inventory-snapshot.service';
import {
  totalInventoryValue,
  totalOnHandQty,
} from '../../../core/inventory/product-inventory-qty.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProductDetailDto } from '../../../core/models/product.model';
import { ProductBarcodeKind, type ProductBarcodeKindValue } from '../../../core/models/product.model';
import { CATALOG_PRODUCT_PERMISSIONS } from '../../../core/products/catalog-product-permissions';
import { ProductsService } from '../../../core/products/products.service';
import { ProductSummaryPanelComponent } from './product-summary-panel.component';
import { ProductAccountingTabComponent } from './tabs/product-accounting-tab.component';
import { ProductBarcodesTabComponent } from './tabs/product-barcodes-tab.component';
import { ProductBasicTabComponent } from './tabs/product-basic-tab.component';
import { ProductPriceMovementsTabComponent } from './tabs/product-price-movements-tab.component';
import { ProductUnitConversionsTabComponent } from './tabs/product-unit-conversions-tab.component';
import { ProductUnitPricesTabComponent } from './tabs/product-unit-prices-tab.component';
import { ProductVariationsTabComponent } from './tabs/product-variations-tab.component';
import { ProductWarehousesTabComponent } from './tabs/product-warehouses-tab.component';

export type ProductFormTabId =
  | 'basic'
  | 'warehouses'
  | 'accounting'
  | 'barcodes'
  | 'unit-conversions'
  | 'variations'
  | 'unit-prices'
  | 'price-movements';

const TAB_IDS: ProductFormTabId[] = [
  'basic',
  'warehouses',
  'accounting',
  'barcodes',
  'unit-conversions',
  'variations',
  'unit-prices',
  'price-movements',
];

const PRODUCT_FORM_TABS: ReadonlyArray<{
  id: ProductFormTabId;
  labelKey: string;
  icon: string;
}> = [
  { id: 'basic', labelKey: 'productForm.tabBasic', icon: 'info' },
  { id: 'warehouses', labelKey: 'productForm.tabWarehouses', icon: 'warehouse' },
  { id: 'accounting', labelKey: 'productForm.tabAccounting', icon: 'account_balance' },
  { id: 'barcodes', labelKey: 'productForm.tabBarcodes', icon: 'barcode' },
  { id: 'unit-conversions', labelKey: 'productForm.tabUnitConversions', icon: 'sync_alt' },
  { id: 'variations', labelKey: 'productForm.tabVariations', icon: 'category' },
  { id: 'unit-prices', labelKey: 'productForm.tabUnitPrices', icon: 'sell' },
  { id: 'price-movements', labelKey: 'productForm.tabPriceMovements', icon: 'history' },
];

function normalizeProductFormTab(raw: string | null): ProductFormTabId | null {
  if (!raw) {
    return null;
  }
  if (raw === 'prices') {
    return 'unit-prices';
  }
  return TAB_IDS.includes(raw as ProductFormTabId) ? (raw as ProductFormTabId) : null;
}

@Component({
  selector: 'app-add-edit-product',
  imports: [
    TranslatePipe,
    ProductSummaryPanelComponent,
    ProductBasicTabComponent,
    ProductWarehousesTabComponent,
    ProductAccountingTabComponent,
    ProductBarcodesTabComponent,
    ProductUnitConversionsTabComponent,
    ProductVariationsTabComponent,
    ProductUnitPricesTabComponent,
    ProductPriceMovementsTabComponent,
  ],
  templateUrl: './add-edit-product.component.html',
  styleUrls: ['./product-form.shared.scss', './add-edit-product.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditProductComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild(ProductBasicTabComponent) private basicTab?: ProductBasicTabComponent;
  @ViewChild(ProductAccountingTabComponent) private accountingTab?: ProductAccountingTabComponent;
  @ViewChild(ProductWarehousesTabComponent) private warehousesTab?: ProductWarehousesTabComponent;
  @ViewChild(ProductBarcodesTabComponent) private barcodesTab?: ProductBarcodesTabComponent;
  @ViewChild(ProductUnitConversionsTabComponent) private unitConversionsTab?: ProductUnitConversionsTabComponent;
  @ViewChild(ProductVariationsTabComponent) private variationsTab?: ProductVariationsTabComponent;
  @ViewChild(ProductUnitPricesTabComponent) private unitPricesTab?: ProductUnitPricesTabComponent;
  @ViewChild(ProductPriceMovementsTabComponent) private priceMovementsTab?: ProductPriceMovementsTabComponent;

  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly productsApi = inject(ProductsService);
  private readonly inventorySnapshot = inject(ProductInventorySnapshotService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly detail = signal<ProductDetailDto | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly activeTab = signal<ProductFormTabId>('basic');
  protected readonly logoPreviewUrl = signal<string | null>(null);
  protected readonly inventoryLoading = signal(false);
  protected readonly summaryOnHandQty = signal<number | null>(null);
  protected readonly summaryInventoryValue = signal<number | null>(null);
  protected readonly summaryLinkedWarehouseCount = signal<number | null>(null);

  protected readonly tabs = PRODUCT_FORM_TABS;
  protected readonly ProductBarcodeKind = ProductBarcodeKind;

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly tabsEnabled = computed(() => !this.isCreate() && !!this.publicId());

  protected readonly saveButtonKey = computed(() =>
    this.isCreate() && this.activeTab() === 'basic' ? 'productForm.saveAndContinue' : 'productForm.save',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'productForm.pageSubtitleCreate' : 'productForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'productForm.breadcrumbCreate' : 'productForm.breadcrumbEdit',
  );

  protected readonly isVariantProduct = computed(() => this.detail()?.isVariantProduct ?? false);

  protected readonly readOnlyTab = computed(
    () => this.activeTab() === 'price-movements',
  );

  protected summaryDisplayName(): string {
    const d = this.detail();
    if (!d) {
      return this.i18n.translate('productForm.summaryNamePlaceholder');
    }
    const ar = d.nameAr?.trim();
    const en = d.nameEn?.trim();
    return this.i18n.lang() === 'ar' ? ar || en || this.i18n.translate('productForm.summaryNamePlaceholder') : en || ar || this.i18n.translate('productForm.summaryNamePlaceholder');
  }

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('productForm.noPermission'), 'add-edit-product-perm-0');
      }
      if (!this.tabsEnabled()) {
        toastPermissionWarning(this.toast, this.i18n.translate('productForm.tabsDisabledHint'), 'add-edit-product-perm-1');
      }
    });

    // eslint-disable-next-line no-console
    console.log('[AddEditProduct] constructor (component created)');
    const tab = normalizeProductFormTab(this.route.snapshot.queryParamMap.get('tab'));
    if (tab) {
      this.activeTab.set(tab);
    }
    this.ensureValidActiveTab();

    combineLatest([this.route.paramMap, this.route.url])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, url]) => {
        const pid = params.get('publicId');
        const isNew = url.some((s) => s.path === 'new');
        this.syncRouteState(pid, isNew);
      });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const tab = normalizeProductFormTab(params.get('tab'));
      if (tab && !this.tabDisabled(tab)) {
        this.activeTab.set(tab);
      } else {
        this.ensureValidActiveTab();
      }
    });

    afterNextRender(() => {
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.initLoad(),
        error: () => this.initLoad(),
      });
    });
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.can(CATALOG_PRODUCT_PERMISSIONS.create)
      : this.can(CATALOG_PRODUCT_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.can(CATALOG_PRODUCT_PERMISSIONS.create)
      : this.can(CATALOG_PRODUCT_PERMISSIONS.view);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected tabDisabled(tab: ProductFormTabId): boolean {
    return tab !== 'basic' && !this.tabsEnabled();
  }

  protected setTab(tab: ProductFormTabId): void {
    if (this.tabDisabled(tab)) {
      return;
    }
    // eslint-disable-next-line no-console
    console.log('[AddEditProduct] setTab', { tab, hasDetail: !!this.detail(), isCreate: this.isCreate() });
    this.activeTab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/products/products');
  }

  protected save(): void {
    if (!this.hasSavePermission() || this.readOnlyTab()) {
      return;
    }
    const tab = this.activeTab();
    const done = () => this.saving.set(false);

    if (tab === 'basic') {
      this.saving.set(true);
      if (!this.basicTab) {
        done();
        this.error.set(this.i18n.translate('productForm.loadTabFailed'));
        return;
      }
      this.basicTab.trySave();
      return;
    }

    this.saving.set(true);

    switch (tab) {
      case 'accounting':
        if (this.accountingTab) {
          this.accountingTab.trySave();
        } else {
          done();
        }
        break;
      case 'warehouses':
        if (this.warehousesTab) {
          this.warehousesTab.trySave();
        } else {
          done();
        }
        break;
      case 'barcodes':
        if (this.barcodesTab) {
          this.barcodesTab.trySave();
        } else {
          done();
        }
        break;
      case 'unit-conversions':
        if (this.unitConversionsTab) {
          this.unitConversionsTab.trySave();
        } else {
          done();
        }
        break;
      case 'variations':
        if (this.variationsTab) {
          this.variationsTab.trySave();
        } else {
          done();
        }
        break;
      case 'unit-prices':
        if (this.unitPricesTab) {
          this.unitPricesTab.trySave();
        } else {
          done();
        }
        break;
      default:
        done();
    }
  }

  protected effectiveBarcodeBehaviorType(): ProductBarcodeKindValue {
    const fromDetail = this.detail()?.barcodeBehaviorType;
    if (fromDetail !== undefined && fromDetail !== null) {
      return fromDetail;
    }
    return this.basicTab?.currentBarcodeBehaviorType() ?? ProductBarcodeKind.NormalScan;
  }

  protected onBasicCreated(id: string): void {
    this.saving.set(false);
    this.isCreate.set(false);
    this.publicId.set(id);
    const behavior = this.basicTab?.currentBarcodeBehaviorType() ?? ProductBarcodeKind.NormalScan;
    const nextTab: ProductFormTabId =
      this.activeTab() === 'basic'
        ? behavior === ProductBarcodeKind.ScaleWeighted
          ? 'barcodes'
          : 'warehouses'
        : this.activeTab();
    this.activeTab.set(nextTab);
    void this.router.navigate(['/app/products/products', id, 'edit'], {
      queryParams: { tab: nextTab },
      replaceUrl: true,
    });
    this.reloadDetail(id);
    this.syncPendingBarcodeAfterProductSave();
  }

  protected onBasicSaved(): void {
    this.saving.set(false);
    this.success.set(this.i18n.translate('productForm.saveSuccess'));
    const pid = this.publicId();
    if (pid) {
      this.reloadDetail(pid);
      this.syncPendingBarcodeAfterProductSave();
    }
  }

  protected onTabSaved(messageKey = 'productForm.saveSuccess'): void {
    this.saving.set(false);
    this.success.set(this.i18n.translate(messageKey));
    const pid = this.publicId();
    if (pid) {
      this.reloadInventorySnapshot(pid);
    }
  }

  protected onWarehousesInventoryRefreshed(): void {
    const pid = this.publicId();
    if (pid) {
      this.reloadInventorySnapshot(pid);
    }
  }

  protected onSaveFailed(msg: string): void {
    this.saving.set(false);
    if (msg) {
      this.error.set(msg);
    }
  }

  protected onDetailLoaded(d: ProductDetailDto): void {
    this.detail.set(d);
    this.reloadInventorySnapshot(d.publicId);
  }

  protected onLogoPreview(url: string | null): void {
    this.logoPreviewUrl.set(url);
  }

  private initLoad(): void {
    if (!this.canAccessPage()) {
      return;
    }
    const pid = this.publicId();
    if (pid) {
      this.reloadDetail(pid);
    }
  }

  private syncRouteState(publicIdParam: string | null, isNewRoute: boolean): void {
    const prevPid = this.publicId();
    const isCreate = isNewRoute || !publicIdParam;
    this.isCreate.set(isCreate);
    const editId = !isCreate && publicIdParam ? publicIdParam : null;
    this.publicId.set(editId);
    this.ensureValidActiveTab();

    if (!this.canAccessPage()) {
      return;
    }

    if (editId && editId !== prevPid) {
      this.reloadDetail(editId);
    }
  }

  private ensureValidActiveTab(): void {
    if (!this.tabsEnabled() && this.activeTab() !== 'basic') {
      this.activeTab.set('basic');
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { tab: 'basic' },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  private reloadInventorySnapshot(productPublicId: string): void {
    const d = this.detail();
    if (!d?.trackInventory) {
      this.summaryOnHandQty.set(null);
      this.summaryInventoryValue.set(null);
      this.summaryLinkedWarehouseCount.set(null);
      this.inventoryLoading.set(false);
      return;
    }
    const pid = productPublicId.trim();
    if (!pid) {
      return;
    }
    this.inventoryLoading.set(true);
    const canViewBalances = authHasInventoryBalanceViewPermission(this.auth);
    forkJoin({
      warehouses: this.productsApi.listWarehouses(pid).pipe(catchError(() => of([]))),
      balances: canViewBalances
        ? this.inventorySnapshot.listBalancesForProduct(pid)
        : of([]),
    })
      .pipe(
        finalize(() => this.inventoryLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ warehouses, balances }) => {
          this.summaryLinkedWarehouseCount.set(warehouses.length);
          if (canViewBalances) {
            this.summaryOnHandQty.set(totalOnHandQty(balances));
            this.summaryInventoryValue.set(totalInventoryValue(balances));
          } else {
            this.summaryOnHandQty.set(null);
            this.summaryInventoryValue.set(null);
          }
        },
        error: () => {
          this.summaryOnHandQty.set(null);
          this.summaryInventoryValue.set(null);
          this.summaryLinkedWarehouseCount.set(null);
        },
      });
  }

  private syncPendingBarcodeAfterProductSave(): void {
    if (!this.barcodesTab?.hasPendingBarcode()) {
      return;
    }
    this.barcodesTab.trySavePendingIfAny();
  }

  private reloadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.productsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.detail.set(d);
          this.basicTab?.patchFromDetail(d);
          this.reloadInventorySnapshot(publicId);
        },
        error: (err) =>
          this.onSaveFailed(
            err instanceof Error ? err.message : this.i18n.translate('login.errors.generic'),
          ),
      });
  }
}
