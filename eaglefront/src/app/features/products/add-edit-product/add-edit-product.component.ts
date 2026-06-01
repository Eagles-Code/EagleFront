import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProductDetailDto } from '../../../core/models/product.model';
import { CATALOG_PRODUCT_PERMISSIONS } from '../../../core/products/catalog-product-permissions';
import { ProductsService } from '../../../core/products/products.service';
import { ProductSummaryPanelComponent } from './product-summary-panel.component';
import { ProductAccountingTabComponent } from './tabs/product-accounting-tab.component';
import { ProductBarcodesTabComponent } from './tabs/product-barcodes-tab.component';
import { ProductBasicTabComponent } from './tabs/product-basic-tab.component';
import { ProductPricesTabComponent } from './tabs/product-prices-tab.component';
import { ProductUnitConversionsTabComponent } from './tabs/product-unit-conversions-tab.component';
import { ProductVariationsTabComponent } from './tabs/product-variations-tab.component';
import { ProductWarehousesTabComponent } from './tabs/product-warehouses-tab.component';

export type ProductFormTabId =
  | 'basic'
  | 'warehouses'
  | 'accounting'
  | 'barcodes'
  | 'unit-conversions'
  | 'variations'
  | 'prices';

const TAB_IDS: ProductFormTabId[] = [
  'basic',
  'warehouses',
  'accounting',
  'barcodes',
  'unit-conversions',
  'variations',
  'prices',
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
  { id: 'prices', labelKey: 'productForm.tabPrices', icon: 'sell' },
];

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
    ProductPricesTabComponent,
  ],
  templateUrl: './add-edit-product.component.html',
  styleUrls: ['./product-form.shared.scss', './add-edit-product.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditProductComponent {
  @ViewChild(ProductBasicTabComponent) private basicTab?: ProductBasicTabComponent;
  @ViewChild(ProductAccountingTabComponent) private accountingTab?: ProductAccountingTabComponent;
  @ViewChild(ProductWarehousesTabComponent) private warehousesTab?: ProductWarehousesTabComponent;
  @ViewChild(ProductBarcodesTabComponent) private barcodesTab?: ProductBarcodesTabComponent;
  @ViewChild(ProductUnitConversionsTabComponent) private unitConversionsTab?: ProductUnitConversionsTabComponent;
  @ViewChild(ProductVariationsTabComponent) private variationsTab?: ProductVariationsTabComponent;
  @ViewChild(ProductPricesTabComponent) private pricesTab?: ProductPricesTabComponent;

  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly productsApi = inject(ProductsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly detail = signal<ProductDetailDto | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);
  protected readonly activeTab = signal<ProductFormTabId>('basic');
  protected readonly logoPreviewUrl = signal<string | null>(null);

  protected readonly tabs = PRODUCT_FORM_TABS;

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
    const tab = this.route.snapshot.queryParamMap.get('tab') as ProductFormTabId | null;
    if (tab && TAB_IDS.includes(tab)) {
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
      const tab = params.get('tab') as ProductFormTabId | null;
      if (tab && TAB_IDS.includes(tab) && !this.tabDisabled(tab)) {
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
    if (!this.hasSavePermission()) {
      return;
    }
    this.error.set(null);
    this.success.set(null);

    const tab = this.activeTab();
    const done = () => this.saving.set(false);

    if (tab === 'basic') {
      this.saving.set(true);
      this.basicTab?.trySave();
      return;
    }

    this.saving.set(true);

    switch (tab) {
      case 'accounting':
        this.accountingTab?.trySave();
        break;
      case 'warehouses':
        this.warehousesTab?.trySave();
        break;
      case 'barcodes':
        this.barcodesTab?.trySave();
        break;
      case 'unit-conversions':
        this.unitConversionsTab?.trySave();
        break;
      case 'variations':
        this.variationsTab?.trySave();
        break;
      case 'prices':
        this.pricesTab?.trySave();
        break;
      default:
        done();
    }
  }

  protected onBasicCreated(id: string): void {
    this.saving.set(false);
    this.isCreate.set(false);
    this.publicId.set(id);
    this.success.set(this.i18n.translate('productForm.saveBasicTabsEnabled'));
    const nextTab: ProductFormTabId = this.activeTab() === 'basic' ? 'warehouses' : this.activeTab();
    this.activeTab.set(nextTab);
    void this.router.navigate(['/app/products/products', id, 'edit'], {
      queryParams: { tab: nextTab },
      replaceUrl: true,
    });
    this.reloadDetail(id);
  }

  protected onBasicSaved(): void {
    this.saving.set(false);
    this.success.set(this.i18n.translate('productForm.saveSuccess'));
    const pid = this.publicId();
    if (pid) {
      this.reloadDetail(pid);
    }
  }

  protected onTabSaved(messageKey = 'productForm.saveSuccess'): void {
    this.saving.set(false);
    this.success.set(this.i18n.translate(messageKey));
  }

  protected onSaveFailed(msg: string): void {
    this.saving.set(false);
    this.error.set(msg);
  }

  protected onDetailLoaded(d: ProductDetailDto): void {
    this.detail.set(d);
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

  private reloadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.productsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.detail.set(d);
          this.basicTab?.patchFromDetail(d);
        },
        error: (err) =>
          this.onSaveFailed(
            err instanceof Error ? err.message : this.i18n.translate('login.errors.generic'),
          ),
      });
  }

}
