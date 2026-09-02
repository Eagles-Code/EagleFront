import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../../core/ui/app-pagination-nav.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
  effect,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferFulfillmentStatusValue,
} from '../../../../core/inventory/inventory-transfer.model';
import type { InventoryTransferProductLineListItemDto } from '../../../../core/inventory/inventory-transfer-product-line.model';
import {
  authHasInventoryTransferViewPermission,
} from '../../../../core/inventory/inventory-transfer-permissions';
import { inventoryTransferFulfillmentStatusBadgeClass } from '../../../../core/inventory/inventory-transfer-status.util';
import { InventoryTransferProductLinesService } from '../../../../core/inventory/inventory-transfer-product-lines.service';
import { mapListRowsToDocument } from '../../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import type { ProductLookupItem } from '../../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { ProductsService } from '../../../../core/products/products.service';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { resolveInventoryTransferError } from '../../inventory-transfers/inventory-transfer-error.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';
import { AppFilterAutocompleteOpenDirective } from '../../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import { normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';

@Component({
  selector: 'app-inventory-transfer-lines-management',
  imports: [
    FormsModule,
    NgClass, TranslatePipe, RouterLink, PrintExportToolbarComponent, AppPaginationNavComponent,
    AppDateInputComponent,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './inventory-transfer-lines-management.component.html',
  styleUrl: './inventory-transfer-lines-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryTransferLinesManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  protected readonly FulfillmentStatus = InventoryTransferFulfillmentStatus;
  private readonly auth = inject(AuthService);
  private readonly api = inject(InventoryTransferProductLinesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  protected override readonly resourceCode = 'inventory.transfer';
  protected override readonly printDocumentKind = 'inventory-transfer';

  protected override get reportFileName(): string {
    return 'inventory-transfer-lines';
  }

  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rows = signal<InventoryTransferProductLineListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);

  protected readonly draftWarehouseId = signal('');
  protected readonly draftStatus = signal<string>('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftSearch = signal('');
  protected readonly draftProductId = signal('');
  protected readonly draftProductSearch = signal('');
  protected readonly productPickerOpen = signal(false);

  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedStatus = signal<InventoryTransferFulfillmentStatusValue | null>(null);
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedSearch = signal('');
  protected readonly appliedProductId = signal('');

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

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('inventoryTransferLinesManagement.noPermission'),
          'inventory-transfer-lines-management-perm-0',
        );
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              warehousePublicId: this.appliedWarehouseId() || null,
              status: this.appliedStatus(),
              fromUtc: this.toUtcStart(this.appliedFromDate()),
              toUtc: this.toUtcEnd(this.appliedToDate()),
              search: this.appliedSearch() || null,
              productPublicId: this.appliedProductId() || null,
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

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasInventoryTransferViewPermission(this.auth);
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected warehouseName(row: InventoryTransferProductLineListItemDto, kind: 'from' | 'to'): string {
    if (kind === 'from') {
      return this.i18n.lang() === 'en' ? row.fromWarehouseNameEn : row.fromWarehouseNameAr;
    }
    return this.i18n.lang() === 'en' ? row.toWarehouseNameEn : row.toWarehouseNameAr;
  }

  protected productName(row: InventoryTransferProductLineListItemDto): string {
    return this.i18n.lang() === 'en' ? row.productNameEn || row.productCode : row.productNameAr || row.productCode;
  }

  protected unitLabel(row: InventoryTransferProductLineListItemDto): string {
    return this.i18n.lang() === 'en' ? row.unitNameEn : row.unitNameAr;
  }

  protected statusLabel(status: InventoryTransferFulfillmentStatusValue): string {
    return this.i18n.translate(`inventoryTransferManagement.status.${status}`);
  }

  protected statusClass(status: InventoryTransferFulfillmentStatusValue): string {
    return inventoryTransferFulfillmentStatusBadgeClass(status);
  }

  protected productOptionLabel(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${name} (${p.code})` : name;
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

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
const s = this.draftStatus();
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.appliedStatus.set(s ? (Number(s) as InventoryTransferFulfillmentStatusValue) : null);
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedSearch.set(this.draftSearch().trim());
    this.appliedProductId.set(this.draftProductId());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestLoad();
  }

  protected formatDate(dateLike: string): string {
    if (!dateLike) {
      return '—';
    }
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  protected formatQty(qty: number): string {
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return qty.toLocaleString(locale, { maximumFractionDigits: 2 });
  }

  protected viewTransfer(row: InventoryTransferProductLineListItemDto): void {
    void this.router.navigate(['/app/inventory/transfers', row.transferPublicId]);
  }

  protected printList(): void {
    super.printReport();
  }

  protected override exportPdf(): void {
    super.exportPdf();
  }

  protected override exportExcel(): void {
    super.exportExcel();
  }

  protected override exportCsv(): void {
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const headers = ['Code', 'From', 'To', 'Date', 'Product', 'Unit', 'Qty', 'Status'];
    return mapListRowsToDocument({
      title: this.i18n.translate('inventoryTransferLinesManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.transferCode,
          this.warehouseName(r, 'from'),
          this.warehouseName(r, 'to'),
          r.transferDate,
          this.productName(r),
          this.unitLabel(r),
          String(r.expectedQty),
          this.statusLabel(r.fulfillmentStatus),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private ensureUserThenLoad(): void {
    forkJoin({
      warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ warehouses, products }) => {
        this.warehouses.set(warehouses);
        this.products.set(products);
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

  private toUtcStart(dateStr: string): string | null {
    const d = dateStr?.trim();
    if (!d) {
      return null;
    }
    return new Date(`${d}T00:00:00`).toISOString();
  }

  private toUtcEnd(dateStr: string): string | null {
    const d = dateStr?.trim();
    if (!d) {
      return null;
    }
    return new Date(`${d}T23:59:59.999`).toISOString();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventoryTransferLinesManagement.errorForbidden');
      }
      return resolveInventoryTransferError(err, this.i18n);
    }
    return this.i18n.translate('login.errors.generic');
  }
}
