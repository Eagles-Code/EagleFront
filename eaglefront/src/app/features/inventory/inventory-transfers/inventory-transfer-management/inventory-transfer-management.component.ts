import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../../core/ui/app-pagination-nav.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferFulfillmentStatusValue,
  type InventoryTransferListItemDto,
} from '../../../../core/inventory/inventory-transfer.model';
import {
  authHasInventoryTransferCreatePermission,
  authHasInventoryTransferEditPermission,
  authHasInventoryTransferViewPermission,
} from '../../../../core/inventory/inventory-transfer-permissions';
import { mapListRowsToDocument } from '../../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import type { InventoryTransfersSummaryDto } from '../../../../core/inventory/inventory-transfer.model';
import {
  canCancelInventoryTransfer,
  inventoryTransferFulfillmentStatusBadgeClass,
} from '../../../../core/inventory/inventory-transfer-status.util';
import { InventoryTransfersService } from '../../../../core/inventory/inventory-transfers.service';
import { resolveInventoryTransferError } from '../inventory-transfer-error.util';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import type { InventoryTransfersSummaryQuery } from '../../../../core/inventory/inventory-transfer.model';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-inventory-transfer-management',
  imports: [
    FormsModule,
    NgClass, TranslatePipe, PrintExportToolbarComponent,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './inventory-transfer-management.component.html',
  styleUrl: './inventory-transfer-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryTransferManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  protected readonly FulfillmentStatus = InventoryTransferFulfillmentStatus;
  private readonly auth = inject(AuthService);
  private readonly transfersApi = inject(InventoryTransfersService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'inventory.transfer';
  protected override readonly printDocumentKind = 'inventory-transfer';

  protected override get reportFileName(): string {
    return 'inventory-transfers';
  }

  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly rows = signal<InventoryTransferListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly summary = signal<InventoryTransfersSummaryDto | null>(null);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly draftWarehouseId = signal('');
  protected readonly draftStatus = signal<string>('');
  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedStatus = signal<InventoryTransferFulfillmentStatusValue | null>(null);
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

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

  protected readonly inTransitRows = computed(() =>
    this.rows().filter(
      (r) =>
        r.fulfillmentStatus === InventoryTransferFulfillmentStatus.InTransit ||
        r.fulfillmentStatus === InventoryTransferFulfillmentStatus.PartiallyReceived,
    ),
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryTransferManagement.noPermission'), 'inventory-transfer-management-perm-0');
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
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.transfersApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              warehousePublicId: this.appliedWarehouseId() || null,
              status: this.appliedStatus(),
              fromUtc: fromUtc ?? undefined,
              toUtc: toUtc ?? undefined,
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

  protected hasCreatePermission(): boolean {
    return authHasInventoryTransferCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasInventoryTransferEditPermission(this.auth);
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected warehouseName(row: InventoryTransferListItemDto, kind: 'from' | 'to'): string {
    if (kind === 'from') {
      return this.i18n.lang() === 'en' ? row.fromWarehouseNameEn : row.fromWarehouseNameAr;
    }
    return this.i18n.lang() === 'en' ? row.toWarehouseNameEn : row.toWarehouseNameAr;
  }

  protected statusLabel(status: InventoryTransferFulfillmentStatusValue): string {
    return this.i18n.translate(`inventoryTransferManagement.status.${status}`);
  }

  protected statusClass(status: InventoryTransferFulfillmentStatusValue): string {
    return inventoryTransferFulfillmentStatusBadgeClass(status);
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

  protected createTransfer(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigate(['/app/inventory/transfers/new']);
  }

  protected viewTransfer(row: InventoryTransferListItemDto): void {
    void this.router.navigate(['/app/inventory/transfers', row.publicId]);
  }

  protected editTransfer(row: InventoryTransferListItemDto): void {
    if (row.fulfillmentStatus !== InventoryTransferFulfillmentStatus.Draft) {
      return;
    }
    void this.router.navigate(['/app/inventory/transfers', row.publicId, 'edit']);
  }

  protected receiveTransfer(row: InventoryTransferListItemDto): void {
    if (!row.canCurrentUserReceive) {
      return;
    }
    if (
      row.fulfillmentStatus !== InventoryTransferFulfillmentStatus.InTransit &&
      row.fulfillmentStatus !== InventoryTransferFulfillmentStatus.PartiallyReceived
    ) {
      return;
    }
    void this.router.navigate(['/app/inventory/transfers', row.publicId, 'receive']);
  }

  protected canCancelRow(row: InventoryTransferListItemDto): boolean {
    return canCancelInventoryTransfer(row.fulfillmentStatus) && this.hasEditPermission();
  }

  protected cancelTransfer(row: InventoryTransferListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.canCancelRow(row) || this.rowBusyPublicId()) {
      return;
    }
    const msg = this.i18n.translate('inventoryTransferManagement.confirmCancel');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.transfersApi
      .cancel(row.publicId)
      .pipe(
        finalize(() => this.rowBusyPublicId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success(this.i18n.translate('inventoryTransferManagement.cancelSuccess'));
          this.requestLoad();
        },
        error: (err: unknown) => this.error.set(resolveInventoryTransferError(err, this.i18n)),
      });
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
    const headers = ['Code', 'From', 'To', 'Date', 'Status', 'Lines', 'Qty'];
    return mapListRowsToDocument({
      title: this.i18n.translate('inventoryTransferManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.code,
          this.warehouseName(r, 'from'),
          this.warehouseName(r, 'to'),
          r.transferDate,
          this.statusLabel(r.fulfillmentStatus),
          String(r.lineCount),
          String(r.totalQty),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private buildSummaryQuery(): InventoryTransfersSummaryQuery {
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      warehousePublicId: this.appliedWarehouseId() || null,
      status: this.appliedStatus(),
      fromUtc: fromUtc ?? undefined,
      toUtc: toUtc ?? undefined,
    };
  }

  private refreshSummary(): void {
    this.transfersApi
      .getSummary(this.buildSummaryQuery())
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => this.summary.set(summary));
  }

  private ensureUserThenLoad(): void {
    this.warehousesApi
      .lookup({ includeInactive: false })
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouses) => this.warehouses.set(warehouses));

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
    this.refreshSummary();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventoryTransferManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
