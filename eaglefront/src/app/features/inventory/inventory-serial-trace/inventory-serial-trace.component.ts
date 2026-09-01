import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, finalize, map, of, switchMap } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  inventorySerialDisplayChipKind,
  inventorySerialDisplayLabelKey,
} from '../../../core/inventory/inventory-serial-dto-normalize';
import { inventoryMovementReferenceLink, InventoryReferenceEntityType } from '../../../core/inventory/inventory-movement-reference.util';
import { serialTimelineEventCategoryI18nKey } from '../../../core/inventory/inventory-serial-timeline-category.util';
import {
  type InventorySerialListItemDto,
  type SerialInventoryTimelineItemDto,
} from '../../../core/inventory/inventory-serial.model';
import {
  authHasInventorySerialViewPermission,
} from '../../../core/inventory/inventory-serial-permissions';
import { InventorySerialsService } from '../../../core/inventory/inventory-serials.service';
import { AuthService } from '../../../core/auth/auth.service';
import { mapListRowsToDocument } from '../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-inventory-serial-trace',
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './inventory-serial-trace.component.html',
  styleUrl: './inventory-serial-trace.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventorySerialTraceComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly serialsApi = inject(InventorySerialsService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'inventory.serial';

  protected override get reportFileName(): string {
    return 'inventory-serial-trace';
  }

  protected readonly loading = signal(false);
  protected readonly searched = signal(false);
  protected readonly serialRow = signal<InventorySerialListItemDto | null>(null);
  protected readonly candidateRows = signal<InventorySerialListItemDto[]>([]);
  protected readonly allTimeline = signal<SerialInventoryTimelineItemDto[]>([]);
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly timeline = computed(() =>
    this.applyDateFilter(this.allTimeline(), this.appliedFromDate(), this.appliedToDate()),
  );

  protected readonly hasFilteredEmpty = computed(
    () => this.allTimeline().length > 0 && this.timeline().length === 0,
  );

  protected readonly form = this.fb.nonNullable.group({
    serialNo: ['', Validators.required],
    fromDate: [''],
    toDate: [''],
  });

  protected readonly productName = computed(() => {
    const row = this.serialRow();
    if (!row) {
      return '—';
    }
    const langEn = this.i18n.lang() === 'en';
    const primary = langEn ? row.productNameEn || row.productCode : row.productNameAr || row.productCode;
    const secondary = langEn ? row.productNameAr : row.productNameEn;
    return secondary ? `${primary} (${secondary})` : primary;
  });

  protected readonly warehouseName = computed(() => {
    const row = this.serialRow();
    if (!row) {
      return '—';
    }
    const langEn = this.i18n.lang() === 'en';
    return langEn
      ? row.warehouseNameEn || row.warehouseCode
      : row.warehouseNameAr || row.warehouseCode;
  });

  constructor() {
    super();
    afterNextRender(() => this.ensureDefaultTemplate());

    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('inventorySerialTrace.noPermission'),
          'inventory-serial-trace-perm',
        );
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasInventorySerialViewPermission(this.auth);
  }

  protected search(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    const serialNo = this.form.controls.serialNo.value.trim();
    if (!serialNo) {
      this.error.set(this.i18n.translate('inventorySerialTrace.validationSerialRequired'));
      return;
    }
    const fromDate = this.form.controls.fromDate.value.trim();
    const toDate = this.form.controls.toDate.value.trim();
    if (fromDate && toDate && fromDate > toDate) {
      this.error.set(this.i18n.translate('inventorySerialTrace.validationDateRange'));
      return;
    }

    this.loading.set(true);
    this.searched.set(true);
    this.serialRow.set(null);
    this.candidateRows.set([]);
    this.allTimeline.set([]);
    this.appliedFromDate.set(fromDate);
    this.appliedToDate.set(toDate);

    this.serialsApi
      .listPaged({ pageNumber: 1, pageSize: 5, serialNo })
      .pipe(
        switchMap((page) => {
          const items = (page.items ?? []).filter(
            (row) => row.serialNo.trim().toLowerCase() === serialNo.toLowerCase(),
          );
          if (items.length === 0) {
            return of({ kind: 'notFound' as const });
          }
          const uniqueProducts = new Set(items.map((row) => row.productPublicId));
          if (uniqueProducts.size > 1) {
            return of({ kind: 'candidates' as const, items });
          }
          const row = items[0];
          return this.serialsApi.getTimeline(row.productPublicId, serialNo).pipe(
            catchError(() => of([] as SerialInventoryTimelineItemDto[])),
            map((timeline) => ({ kind: 'result' as const, row, timeline })),
          );
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          if (result.kind === 'notFound') {
            return;
          }
          if (result.kind === 'candidates') {
            this.candidateRows.set(result.items);
            return;
          }
          this.serialRow.set(result.row);
          this.allTimeline.set(this.sortTimeline(result.timeline));
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected selectCandidate(row: InventorySerialListItemDto): void {
    const serialNo = this.form.controls.serialNo.value.trim();
    this.loading.set(true);
    this.candidateRows.set([]);
    this.loadTimelineForRow(row, serialNo);
  }

  protected timelineTitle(item: SerialInventoryTimelineItemDto): string {
    return this.i18n.lang() === 'en' ? item.titleEn || item.titleAr : item.titleAr || item.titleEn;
  }

  protected timelineDescription(item: SerialInventoryTimelineItemDto): string {
    const title = this.timelineTitle(item);
    const warehouse = this.timelineWarehouseName(item);
    if (warehouse && this.isMaintenanceReceiptEvent(item)) {
      return `${title} — ${this.i18n.translate('inventorySerialTrace.eventWarehouse', { warehouse })}`;
    }
    return title;
  }

  protected timelineWarehouseName(item: SerialInventoryTimelineItemDto): string | null {
    const langEn = this.i18n.lang() === 'en';
    const name = langEn ? item.warehouseNameEn || item.warehouseNameAr : item.warehouseNameAr || item.warehouseNameEn;
    return name?.trim() || null;
  }

  private isMaintenanceReceiptEvent(item: SerialInventoryTimelineItemDto): boolean {
    return item.eventType.trim().toLowerCase().replace(/[\s_-]/g, '').includes('maintenancereceipt');
  }

  protected eventCategoryLabel(item: SerialInventoryTimelineItemDto): string {
    return this.i18n.translate(serialTimelineEventCategoryI18nKey(item));
  }

  protected eventCategoryClass(item: SerialInventoryTimelineItemDto): string {
    const key = serialTimelineEventCategoryI18nKey(item);
    const suffix = key.split('.').pop() ?? 'other';
    return `ist-event--${suffix}`;
  }

  protected displayStatusLabelKey(row: InventorySerialListItemDto): string {
    return inventorySerialDisplayLabelKey(row.status, row.lastMovementType);
  }

  protected displayStatusChipClass(row: InventorySerialListItemDto): string {
    const kind = inventorySerialDisplayChipKind(row.status, row.lastMovementType);
    switch (kind) {
      case 'sold':
        return 'ist-status--sold';
      case 'damaged':
        return 'ist-status--damaged';
      case 'transit':
        return 'ist-status--transit';
      default:
        return 'ist-status--stock';
    }
  }

  protected documentLink(item: SerialInventoryTimelineItemDto): string[] | null {
    return inventoryMovementReferenceLink(
      this.resolveReferenceEntityType(item),
      item.documentNo,
      item.referencePublicId,
    ).route;
  }

  private resolveReferenceEntityType(item: SerialInventoryTimelineItemDto): number {
    if (item.referenceEntityType != null && item.referenceEntityType > 0) {
      return item.referenceEntityType;
    }

    const eventKey = item.eventType.trim().toLowerCase().replace(/[\s_-]/g, '');
    if (eventKey.includes('goodsreceipt')) {
      return InventoryReferenceEntityType.GoodsReceipt;
    }
    if (eventKey.includes('purchasereturn')) {
      return InventoryReferenceEntityType.PurchaseReturn;
    }
    if (eventKey.includes('purchase')) {
      return InventoryReferenceEntityType.PurchaseInvoice;
    }
    if (eventKey.includes('salesreturn')) {
      return InventoryReferenceEntityType.SalesReturn;
    }
    if (eventKey.includes('maintenanceinvoice') || eventKey.includes('sale')) {
      return InventoryReferenceEntityType.SalesInvoice;
    }
    if (eventKey.includes('transfer')) {
      return InventoryReferenceEntityType.InventoryTransfer;
    }
    if (eventKey.includes('openingbalance')) {
      return InventoryReferenceEntityType.InventoryOpeningBalance;
    }
    if (eventKey.includes('maintenance')) {
      return InventoryReferenceEntityType.MaintenanceWorkOrder;
    }
    return 0;
  }

  protected formatDate(iso: string | null | undefined): string {
    if (!iso) {
      return '—';
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  protected candidateLabel(row: InventorySerialListItemDto): string {
    const langEn = this.i18n.lang() === 'en';
    const name = langEn ? row.productNameEn || row.productCode : row.productNameAr || row.productCode;
    return `${row.productCode} — ${name}`;
  }

  protected override exportPdf(): void {
    if (this.timeline().length === 0) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (this.timeline().length === 0) {
      return;
    }
    super.exportExcel();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const row = this.serialRow();
    const headers = [
      this.i18n.translate('inventorySerialTrace.colDate'),
      this.i18n.translate('inventorySerialTrace.colEventType'),
      this.i18n.translate('inventorySerialTrace.colDescription'),
      this.i18n.translate('inventorySerialTrace.colDocumentNo'),
    ];
    const filters: { label: string; value: string }[] = [];
    if (row) {
      filters.push({
        label: this.i18n.translate('inventorySerialTrace.fieldSerial'),
        value: row.serialNo,
      });
      filters.push({
        label: this.i18n.translate('inventorySerialTrace.fieldProductCode'),
        value: row.productCode,
      });
      filters.push({
        label: this.i18n.translate('inventorySerialTrace.fieldProductName'),
        value: this.productName(),
      });
    }
    if (this.appliedFromDate()) {
      filters.push({
        label: this.i18n.translate('inventorySerialTrace.filterFromLabel'),
        value: this.appliedFromDate(),
      });
    }
    if (this.appliedToDate()) {
      filters.push({
        label: this.i18n.translate('inventorySerialTrace.filterToLabel'),
        value: this.appliedToDate(),
      });
    }

    const dataRows = this.timeline().map((item) => ({
      cells: [
        this.formatDate(item.occurredAt),
        this.eventCategoryLabel(item),
        this.timelineDescription(item),
        item.documentNo ? `#${item.documentNo}` : '—',
      ],
    }));

    return mapListRowsToDocument({
      title: this.i18n.translate('inventorySerialTrace.pageTitle'),
      filters,
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: dataRows,
      locale: this.i18n.lang(),
    });
  }

  private loadTimelineForRow(row: InventorySerialListItemDto, serialNo: string): void {
    const fromDate = this.form.controls.fromDate.value.trim();
    const toDate = this.form.controls.toDate.value.trim();
    this.appliedFromDate.set(fromDate);
    this.appliedToDate.set(toDate);

    this.serialsApi
      .getTimeline(row.productPublicId, serialNo)
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of([] as SerialInventoryTimelineItemDto[]);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((timeline) => {
        this.serialRow.set(row);
        this.allTimeline.set(this.sortTimeline(timeline));
      });
  }

  private applyDateFilter(
    items: SerialInventoryTimelineItemDto[],
    fromDate: string,
    toDate: string,
  ): SerialInventoryTimelineItemDto[] {
    const fromMs = fromDate ? this.startOfLocalDay(fromDate).getTime() : null;
    const toMs = toDate ? this.endOfLocalDay(toDate).getTime() : null;
    if (fromMs == null && toMs == null) {
      return items;
    }
    return items.filter((item) => {
      const t = new Date(item.occurredAt).getTime();
      if (Number.isNaN(t)) {
        return false;
      }
      if (fromMs != null && t < fromMs) {
        return false;
      }
      if (toMs != null && t > toMs) {
        return false;
      }
      return true;
    });
  }

  private startOfLocalDay(isoDate: string): Date {
    const [y, m, d] = isoDate.split('-').map(Number);
    return new Date(y, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0);
  }

  private endOfLocalDay(isoDate: string): Date {
    const [y, m, d] = isoDate.split('-').map(Number);
    return new Date(y, (m ?? 1) - 1, d ?? 1, 23, 59, 59, 999);
  }

  private sortTimeline(items: SerialInventoryTimelineItemDto[]): SerialInventoryTimelineItemDto[] {
    return [...items].sort((a, b) => {
      const at = new Date(a.occurredAt).getTime();
      const bt = new Date(b.occurredAt).getTime();
      if (at !== bt) {
        return at - bt;
      }
      return a.eventType.localeCompare(b.eventType);
    });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventorySerialTrace.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
