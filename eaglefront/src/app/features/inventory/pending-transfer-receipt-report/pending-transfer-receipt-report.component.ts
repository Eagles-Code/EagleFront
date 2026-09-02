import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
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
import { EMPTY, Subject, catchError, finalize, forkJoin, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { authHasInventoryInTransitViewPermission } from '../../../core/inventory/inventory-in-transit-permissions';
import {
  aggregatePendingTransferReceiptLines,
  type PendingTransferReceiptRow,
} from '../../../core/inventory/inventory-pending-receipt.util';
import { InventoryTransferProductLinesService } from '../../../core/inventory/inventory-transfer-product-lines.service';
import { mapListRowsToDocument } from '../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { resolveInventoryTransferError } from '../inventory-transfers/inventory-transfer-error.util';

@Component({
  selector: 'app-pending-transfer-receipt-report',
  imports: [FormsModule, TranslatePipe, PrintExportToolbarComponent, AppPaginationNavComponent],
  templateUrl: './pending-transfer-receipt-report.component.html',
  styleUrl: './pending-transfer-receipt-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PendingTransferReceiptReportComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(InventoryTransferProductLinesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'inventory.in-transit';
  protected override readonly printDocumentKind = 'inventory-in-transit';

  protected override get reportFileName(): string {
    return 'pending-transfer-receipt';
  }

  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 20;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly allRows = signal<PendingTransferReceiptRow[]>([]);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly draftWarehouseId = signal('');
  protected readonly appliedWarehouseId = signal('');

  protected readonly totalCount = computed(() => this.allRows().length);
  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalCount() / this.pageSize)),
  );

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const all = this.allRows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: [] as PendingTransferReceiptRow[] };
    }
    const start = idx * ps;
    const slice = all.slice(start, start + ps);
    const from = start + 1;
    const to = Math.min(total, start + slice.length);
    return { from, to, idx, slice };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('pendingTransferReceiptReport.noPermission'),
          'pending-transfer-receipt-perm',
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
            .listAllPendingReceiptLines({
              warehousePublicId: this.appliedWarehouseId() || null,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (lines) => {
          this.allRows.set(aggregatePendingTransferReceiptLines(lines));
          const maxPage = Math.max(0, Math.ceil(this.allRows().length / this.pageSize) - 1);
          if (this.pageIndex() > maxPage) {
            this.pageIndex.set(maxPage);
          }
        },
        error: (err: unknown) => {
          this.allRows.set([]);
          this.error.set(this.resolveError(err));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasInventoryInTransitViewPermission(this.auth);
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected productName(row: PendingTransferReceiptRow): string {
    return this.i18n.lang() === 'en' ? row.productNameEn || row.productCode : row.productNameAr || row.productCode;
  }

  protected applyFilters(): void {
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
  }

  protected formatQty(qty: number): string {
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return qty.toLocaleString(locale, { maximumFractionDigits: 2 });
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
    const productHeader = this.i18n.translate('pendingTransferReceiptReport.colProduct');
    const qtyHeader = this.i18n.translate('pendingTransferReceiptReport.colPendingQty');
    return mapListRowsToDocument({
      title: this.i18n.translate('pendingTransferReceiptReport.pageTitle'),
      columns: [
        { key: 'product', header: productHeader, order: 0, visible: true },
        { key: 'qty', header: qtyHeader, order: 1, visible: true },
      ],
      rows: this.allRows().map((r) => ({
        cells: [this.productName(r), String(r.pendingQty)],
      })),
      locale: this.i18n.lang(),
    });
  }

  private ensureUserThenLoad(): void {
    forkJoin({
      warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ warehouses }) => {
        this.warehouses.set(warehouses);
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
        return this.i18n.translate('pendingTransferReceiptReport.errorForbidden');
      }
      return resolveInventoryTransferError(err, this.i18n);
    }
    return this.i18n.translate('login.errors.generic');
  }
}
