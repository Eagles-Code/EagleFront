import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { InventoryBatchListItemDto } from '../../../core/inventory/inventory-batch.model';
import {
  authHasInventoryBatchCreatePermission,
  authHasInventoryBatchEditPermission,
  authHasInventoryBatchViewPermission,
} from '../../../core/inventory/inventory-batch-permissions';
import { InventoryBatchesService } from '../../../core/inventory/inventory-batches.service';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { dateRangeToUtc } from '../../../core/ui/management-summary.util';
import { FormsModule } from '@angular/forms';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-inventory-batch-management',
  imports: [TranslatePipe, FormsModule, AppDateInputComponent,
    AppPaginationNavComponent,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './inventory-batch-management.component.html',
  styleUrl: './inventory-batch-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryBatchManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly auth = inject(AuthService);
  private readonly batchesApi = inject(InventoryBatchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rows = signal<InventoryBatchListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);

  protected readonly draftWarehouseId = signal('');
  protected readonly draftProductId = signal('');
  protected readonly draftProductSearch = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly draftIncludeInactive = signal(false);
  protected readonly draftExpiryFromDate = signal('');
  protected readonly draftExpiryToDate = signal('');
  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedProductId = signal('');
  protected readonly appliedIncludeInactive = signal(false);
  protected readonly appliedExpiryFromDate = signal('');
  protected readonly appliedExpiryToDate = signal('');

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.draftProductSearch().trim().toLowerCase();
    const list = this.products();
    if (!q) {
      return list.slice(0, 12);
    }
    return list
      .filter((p) => {
        const hay = `${p.code} ${p.nameAr} ${p.nameEn} ${p.sku ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12);
  });

  protected readonly statusActiveCount = computed(() => this.rows().filter((r) => r.isActive).length);
  protected readonly statusInactiveCount = computed(() => this.rows().filter((r) => !r.isActive).length);
  protected readonly activeRatioPercent = computed(() => {
    const total = this.totalCount();
    if (total <= 0) {
      return 0;
    }
    return Math.round((this.statusActiveCount() / total) * 100);
  });

  protected readonly upcomingExpiryRows = computed(() => {
    const now = new Date();
    const max = new Date();
    max.setDate(max.getDate() + 60);
    return this.rows()
      .filter((r) => {
        if (!r.expiryDate) {
          return false;
        }
        const d = new Date(`${r.expiryDate}T00:00:00`);
        return !Number.isNaN(d.getTime()) && d >= now && d <= max;
      })
      .sort((a, b) => (a.expiryDate ?? '').localeCompare(b.expiryDate ?? ''))
      .slice(0, 2);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryBatchManagement.noPermission'), 'inventory-batch-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const { fromUtc: expiryFromUtc, toUtc: expiryToUtc } = dateRangeToUtc(
            this.appliedExpiryFromDate(),
            this.appliedExpiryToDate(),
          );
          return this.batchesApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              warehousePublicId: this.appliedWarehouseId() || null,
              productPublicId: this.appliedProductId() || null,
              includeInactive: this.appliedIncludeInactive(),
              expiryFromUtc,
              expiryToUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.rows.set(res.items ?? []);
          this.totalCount.set(res.totalCount ?? 0);
          this.totalPages.set(res.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveError(err));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasInventoryBatchViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasInventoryBatchCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasInventoryBatchEditPermission(this.auth);
  }

  protected warehouseOptionLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected productOptionLabel(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${name} (${p.code})` : name;
  }

  protected onDraftWarehouseChange(value: string): void {
    this.draftWarehouseId.set(value);
  }

  protected onDraftProductChange(value: string): void {
    this.draftProductId.set(value);
  }

  protected onDraftProductSearchInput(value: string): void {
    this.draftProductSearch.set(value);
    this.draftProductId.set('');
    this.productPickerOpen.set(true);
  }

  protected selectProduct(p: ProductLookupItem): void {
    this.draftProductId.set(p.publicId);
    this.draftProductSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
  }

  protected clearProductFilter(): void {
    this.draftProductId.set('');
    this.draftProductSearch.set('');
    this.productPickerOpen.set(false);
  }

  protected onIncludeInactiveToggle(value: boolean): void {
    this.draftIncludeInactive.set(value);
  }

  protected applyFilters(): void {
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.appliedProductId.set(this.draftProductId());
    this.appliedIncludeInactive.set(this.draftIncludeInactive());
    this.appliedExpiryFromDate.set(this.draftExpiryFromDate());
    this.appliedExpiryToDate.set(this.draftExpiryToDate());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestLoad();
  }

  protected formatDate(dateLike: string | null): string {
    if (!dateLike) {
      return '—';
    }
    const d = new Date(`${dateLike}T00:00:00`);
    if (Number.isNaN(d.getTime())) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  protected formatUnitCost(value: number): string {
    return this.currencyFormat.formatAmount(value);
  }

  protected editBatch(row: InventoryBatchListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/inventory/batches', row.publicId, 'edit']);
  }

  protected createBatch(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigate(['/app/inventory/batches/new']);
  }

  private ensureUserThenLoad(): void {
    forkJoin({
      warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ warehouses, products }) => {
          this.warehouses.set(warehouses);
          this.products.set(products);
          if (this.draftProductId()) {
            const p = products.find((x) => x.publicId === this.draftProductId());
            if (p) {
              this.draftProductSearch.set(this.productOptionLabel(p));
            }
          }
        },
      });

    const u = this.auth.user();
    if (u?.permissions?.length) {
      this.requestLoad();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.requestLoad(),
      error: () => this.requestLoad(),
    });
  }

  private requestLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventoryBatchManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
