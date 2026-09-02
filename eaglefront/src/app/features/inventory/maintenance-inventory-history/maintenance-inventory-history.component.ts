import { FormsModule } from '@angular/forms';
import { CurrencyAmountPipe } from '../../../core/currency';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, forkJoin, of, switchMap } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchesService } from '../../../core/branches/branches.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { MaintenanceInventoryHistoryItemDto } from '../../../core/maintenance/maintenance-inventory.model';
import { MaintenanceInventoryService } from '../../../core/maintenance/maintenance-inventory.service';
import { authHasMaintenanceWorkOrderViewPermission } from '../../../core/maintenance/maintenance-work-order-permissions';
import type { BranchListItemDto } from '../../../core/models/branch.model';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import {
  formatWorkOrderDate,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../../maintenance/work-orders/work-order.util';

@Component({
  selector: 'app-maintenance-inventory-history',
  imports: [
    FormsModule,
    TranslatePipe, RouterLink, DecimalPipe, AppPaginationNavComponent,
    AppDateInputComponent,
  
    CurrencyAmountPipe,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './maintenance-inventory-history.component.html',
  styleUrls: [
    '../maintenance-inventory-filter.scss',
    '../../maintenance/work-orders/_maintenance-badges.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceInventoryHistoryComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(MaintenanceInventoryService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);

  protected readonly draftBranchId = signal('');
  protected readonly draftWarehouseId = signal('');
  protected readonly draftProductId = signal('');
  protected readonly draftProductSearch = signal('');
  protected readonly draftSerialNo = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftInServiceOnly = signal(false);
  protected readonly draftCompletedOnly = signal(false);
  protected readonly productPickerOpen = signal(false);

  protected readonly appliedBranchId = signal('');
  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedProductId = signal('');
  protected readonly appliedSerialNo = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedInServiceOnly = signal(false);
  protected readonly appliedCompletedOnly = signal(false);

  protected readonly rows = signal<MaintenanceInventoryHistoryItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly expandedKeys = signal<ReadonlySet<string>>(new Set());

  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);

  protected readonly statTotal = computed(() => this.totalCount());
  protected readonly statInService = computed(
    () => this.rows().filter((r) => r.isInService).length,
  );
  protected readonly statPartsTotal = computed(() =>
    this.rows().reduce((sum, r) => sum + r.partsTotal, 0),
  );

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.draftProductSearch().trim().toLowerCase();
    const list = this.products();
    if (!q) {
      return list.slice(0, 12);
    }
    return list
      .filter((p) => `${p.code} ${p.nameAr} ${p.nameEn}`.toLowerCase().includes(q))
      .slice(0, 12);
  });

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx };
    }
    return { from: idx * ps + 1, to: Math.min(total, (idx + 1) * ps), idx };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('maintenanceInventoryHistory.noPermission'),
          'maintenance-inventory-history-perm',
        );
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.api
            .listHistory({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: this.appliedBranchId() || null,
              warehousePublicId: this.appliedWarehouseId() || null,
              productPublicId: this.appliedProductId() || null,
              serialNo: this.appliedSerialNo() || null,
              fromUtc: this.appliedFromDate() ? `${this.appliedFromDate()}T00:00:00.000Z` : null,
              toUtc: this.appliedToDate() ? `${this.appliedToDate()}T23:59:59.999Z` : null,
              inServiceOnly: this.appliedInServiceOnly() || null,
              completedOnly: this.appliedCompletedOnly() || null,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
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
    return authHasMaintenanceWorkOrderViewPermission(this.auth);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
this.appliedBranchId.set(this.draftBranchId());
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.appliedProductId.set(this.draftProductId());
    this.appliedSerialNo.set(this.draftSerialNo().trim());
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedInServiceOnly.set(this.draftInServiceOnly());
    this.appliedCompletedOnly.set(this.draftCompletedOnly());
    this.pageIndex.set(0);
    this.expandedKeys.set(new Set());
    this.requestListLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected toggleParts(key: string): void {
    const next = new Set(this.expandedKeys());
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    this.expandedKeys.set(next);
  }

  protected isExpanded(key: string): boolean {
    return this.expandedKeys().has(key);
  }

  protected rowKey(row: MaintenanceInventoryHistoryItemDto): string {
    return row.workOrderPublicId || row.documentNo;
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en || ar : ar || en;
  }

  protected statusLabel(status: MaintenanceInventoryHistoryItemDto['status']): string {
    return workOrderStatusLabel(this.i18n, status);
  }

  protected statusClass(status: MaintenanceInventoryHistoryItemDto['status']): string {
    return workOrderStatusBadgeClass(status);
  }

  protected formatDate(iso: string | null): string {
    return formatWorkOrderDate(this.i18n, iso);
  }

  protected onDraftBranchChange(value: string): void {
    this.draftBranchId.set(value);
  }

  protected onDraftWarehouseChange(value: string): void {
    this.draftWarehouseId.set(value);
  }

  protected onDraftSerialNoInput(value: string): void {
    this.draftSerialNo.set(value);
  }
protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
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

  protected closeProductPicker(): void {
    this.productPickerOpen.set(false);
  }

  protected productOptionLabel(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${name} (${p.code})` : name;
  }

  protected branchOptionLabel(b: BranchListItemDto): string {
    const name = this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
    return b.code ? `${name} (${b.code})` : name;
  }

  protected warehouseOptionLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  private ensureUserThenLoad(): void {
    forkJoin({
      branches: this.branchesApi
        .listPaged({ pageNumber: 1, pageSize: 200, includeInactive: false })
        .pipe(catchError(() => of({ items: [] as BranchListItemDto[] }))),
      warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, warehouses, products }) => {
        this.branches.set(branches.items ?? []);
        this.warehouses.set(warehouses);
        this.products.set(products);
      });

    const loadData = () => {
      if (this.hasViewPermission()) {
        this.requestListLoad();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      loadData();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: loadData,
      error: loadData,
    });
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('maintenanceInventoryHistory.errorForbidden');
    }
    return this.i18n.translate('login.errors.network');
  }
}
