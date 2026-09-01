import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of, switchMap } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { DisplayFormatService } from '../../../core/format/display-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { InventoryBatchListItemDto } from '../../../core/inventory/inventory-batch.model';
import { InventoryBatchesService } from '../../../core/inventory/inventory-batches.service';
import {
  authHasManufacturingReportExportPermission,
  authHasManufacturingReportViewPermission,
} from '../../../core/manufacturing/manufacturing-report-permissions';
import { ManufacturingReportsService } from '../../../core/manufacturing/manufacturing-reports.service';
import type {
  ProductionOrderDetailDto,
  ProductionOrderTimelineEventDto,
  ProductionOrderTraceabilityDto,
} from '../../../core/manufacturing/production-order.model';
import { ProductionOrdersService } from '../../../core/manufacturing/production-orders.service';
import type { TraceabilityReportRowDto } from '../../../core/manufacturing/traceability-report.model';
import {
  buildTraceabilityAlerts,
  buildTraceabilityAuditEntries,
  buildTraceabilityGraph,
  buildTraceabilityInspector,
  buildTraceabilityMovementRows,
  buildTraceabilitySummary,
  findTraceabilityRowByBatchId,
  type TraceabilityGraphNode,
  type TraceabilityMovementStatus,
} from '../production-traceability.util';
import {
  traceabilityReportDownloadCsv,
  traceabilityReportExportCsv,
  traceabilityReportFilterRows,
  traceabilityReportFormatBatchDate,
  traceabilityReportResolveBatch,
  traceabilityReportResolveProductionOrderId,
} from './traceability-report.util';

@Component({
  selector: 'app-traceability-report',
  imports: [TranslatePipe, DecimalPipe, RouterLink],
  templateUrl: './traceability-report.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './traceability-report.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TraceabilityReportComponent {
  protected readonly error = createToastErrorSignal();
  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingTraceabilityReport.noPermission'), 'traceability-report-perm-0');
      }
    });
  }

  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly displayFormat = inject(DisplayFormatService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(ManufacturingReportsService);
  private readonly batchesApi = inject(InventoryBatchesService);
  private readonly productionOrdersApi = inject(ProductionOrdersService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly batchSearchInput = signal('');
  protected readonly selectedTraceBatchId = signal<string | null>(null);
  protected readonly traceMovementFilter = signal<TraceabilityMovementStatus | 'all'>('all');
  protected readonly traceFlowZoom = signal(1);

  protected readonly loading = signal(false);
  protected readonly searched = signal(false);

  protected readonly batch = signal<InventoryBatchListItemDto | null>(null);
  protected readonly flatRows = signal<TraceabilityReportRowDto[]>([]);
  protected readonly detail = signal<ProductionOrderDetailDto | null>(null);
  protected readonly traceability = signal<ProductionOrderTraceabilityDto[]>([]);
  protected readonly timeline = signal<ProductionOrderTimelineEventDto[]>([]);

  protected readonly hasRichData = computed(() => this.traceability().length > 0);

  protected readonly traceabilitySummary = computed(() =>
    buildTraceabilitySummary(this.traceability(), this.detail(), this.i18n.lang()),
  );

  protected readonly traceabilityGraph = computed(() => {
    const b = this.batch();
    return buildTraceabilityGraph(
      this.traceability(),
      this.i18n.lang(),
      b
        ? {
            productCode: b.productCode,
            productNameAr: b.productCode,
            productNameEn: b.productCode,
          }
        : null,
    );
  });

  protected readonly traceabilityMovementRows = computed(() =>
    buildTraceabilityMovementRows(
      this.traceability(),
      this.i18n.lang(),
      this.traceMovementFilter(),
    ),
  );

  protected readonly movementQtyTotal = computed(() =>
    this.traceabilityMovementRows().reduce((sum, row) => sum + row.qty, 0),
  );

  protected readonly flatQtyTotal = computed(() =>
    this.flatRows().reduce((sum, row) => sum + row.qty, 0),
  );

  protected readonly traceabilityAlerts = computed(() => buildTraceabilityAlerts(this.traceability()));

  protected readonly traceabilityAuditEntries = computed(() =>
    buildTraceabilityAuditEntries(this.timeline(), this.i18n.lang()),
  );

  protected readonly selectedTraceRow = computed(() => {
    const selected = this.selectedTraceBatchId();
    const rows = this.traceability();
    if (selected) {
      return findTraceabilityRowByBatchId(rows, selected);
    }
    return rows[0] ?? null;
  });

  protected readonly traceabilityInspector = computed(() =>
    buildTraceabilityInspector(this.selectedTraceRow(), this.i18n.lang()),
  );

  protected readonly traceGraphNodesByColumn = computed(() => {
    const graph = this.traceabilityGraph();
    return {
      raw: graph.nodes.filter((n) => n.column === 'raw'),
      semi: graph.nodes.filter((n) => n.column === 'semi'),
      fg: graph.nodes.filter((n) => n.column === 'fg'),
    };
  });

  protected readonly batchStatusKey = computed(() =>
    this.batch()?.isActive
      ? 'manufacturingTraceabilityReport.batchStatusApproved'
      : 'manufacturingTraceabilityReport.batchStatusInactive',
  );

  protected readonly creationDateLabel = computed(() =>
    traceabilityReportFormatBatchDate(this.batch()?.productionDate ?? null, this.i18n.lang()),
  );

  protected readonly productLabel = computed(() => {
    const b = this.batch();
    if (!b) {
      return '—';
    }
    return b.productCode?.trim() || '—';
  });

  protected hasViewPermission(): boolean {
    return authHasManufacturingReportViewPermission(this.auth);
  }

  protected hasExportPermission(): boolean {
    return authHasManufacturingReportExportPermission(this.auth);
  }

  protected onBatchSearchInput(value: string): void {
    this.batchSearchInput.set(value);
  }

  protected startTracking(): void {
    if (!this.hasViewPermission()) {
      return;
    }

    const term = this.batchSearchInput().trim();
    if (!term) {
      this.error.set(this.i18n.translate('manufacturingTraceabilityReport.batchRequired'));
      return;
    }

    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId) {
      this.error.set(this.i18n.translate('manufacturingTraceabilityReport.noBranch'));
      return;
    }

    this.loading.set(true);
    this.searched.set(true);
    this.resetResults();

    this.batchesApi
      .listPaged({ pageNumber: 1, pageSize: 10, search: term })
      .pipe(
        switchMap((page) => {
          const resolved = traceabilityReportResolveBatch(page.items, term);
          if (!resolved) {
            this.error.set(this.i18n.translate('manufacturingTraceabilityReport.batchNotFound'));
            return of(null);
          }

          this.batch.set(resolved);
          this.selectedTraceBatchId.set(resolved.publicId);

          return this.reportsApi
            .getTraceabilityReport({
              branchPublicId: branchId,
              batchPublicId: resolved.publicId,
            })
            .pipe(
              switchMap((rows) => {
                const filtered = traceabilityReportFilterRows(rows, resolved.publicId);
                this.flatRows.set(filtered.length > 0 ? filtered : rows);

                const poId = traceabilityReportResolveProductionOrderId(
                  filtered.length > 0 ? filtered : rows,
                  resolved.publicId,
                );
                if (!poId) {
                  return of(null);
                }

                return forkJoin({
                  detail: this.productionOrdersApi.getByPublicId(poId),
                  traceability: this.productionOrdersApi.getTraceability(poId),
                  timeline: this.productionOrdersApi.getTimeline(poId),
                });
              }),
            );
        }),
        catchError((err: unknown) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((data) => {
        if (!data) {
          return;
        }
        this.detail.set(data.detail);
        this.traceability.set(data.traceability);
        this.timeline.set(data.timeline);
        const targetBatchId = this.batch()?.publicId ?? null;
        if (targetBatchId) {
          this.selectedTraceBatchId.set(targetBatchId);
        }
      });
  }

  protected refresh(): void {
    if (this.searched()) {
      this.startTracking();
    }
  }

  protected printReport(): void {
    globalThis.print?.();
  }

  protected exportReport(): void {
    if (!this.hasExportPermission()) {
      return;
    }
    const traceRows = this.traceability();
    const flat = this.flatRows();
    if (traceRows.length === 0 && flat.length === 0) {
      return;
    }

    const headers =
      traceRows.length > 0
        ? [
            this.i18n.translate('manufacturingTraceabilityReport.exportColMaterial'),
            this.i18n.translate('manufacturingTraceabilityReport.exportColBatch'),
            this.i18n.translate('manufacturingTraceabilityReport.exportColQty'),
            this.i18n.translate('manufacturingTraceabilityReport.exportColWarehouse'),
            this.i18n.translate('manufacturingTraceabilityReport.exportColUsedAt'),
          ]
        : [
            this.i18n.translate('manufacturingTraceabilityReport.exportColOrder'),
            this.i18n.translate('manufacturingTraceabilityReport.exportColParentBatch'),
            this.i18n.translate('manufacturingTraceabilityReport.exportColBatch'),
            this.i18n.translate('manufacturingTraceabilityReport.exportColQty'),
          ];

    const csv = traceabilityReportExportCsv(traceRows, flat, this.i18n, headers);
    traceabilityReportDownloadCsv(
      `traceability-report-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
  }

  protected selectTraceNode(node: TraceabilityGraphNode): void {
    this.selectedTraceBatchId.set(node.batchPublicId);
  }

  protected setTraceMovementFilter(value: TraceabilityMovementStatus | 'all'): void {
    this.traceMovementFilter.set(value);
  }

  protected zoomTraceFlow(delta: number): void {
    const next = Math.min(1.5, Math.max(0.7, this.traceFlowZoom() + delta));
    const places = this.displayFormat.numberDecimalPlaces();
    const factor = 10 ** places;
    this.traceFlowZoom.set(Math.round(next * factor) / factor);
  }

  protected resetTraceFlowZoom(): void {
    this.traceFlowZoom.set(1);
  }

  protected traceMovementStatusClass(status: TraceabilityMovementStatus): string {
    return status === 'completed' ? 'trr-status trr-status--completed' : 'trr-status trr-status--pending';
  }

  protected traceMovementStatusKey(status: TraceabilityMovementStatus): string {
    return status === 'completed'
      ? 'manufacturingProductionOrderDetail.traceStatusCompleted'
      : 'manufacturingProductionOrderDetail.traceStatusPending';
  }

  private resetResults(): void {
    this.batch.set(null);
    this.flatRows.set([]);
    this.detail.set(null);
    this.traceability.set([]);
    this.timeline.set([]);
    this.selectedTraceBatchId.set(null);
    this.traceMovementFilter.set('all');
    this.traceFlowZoom.set(1);
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('manufacturingTraceabilityReport.errorForbidden');
    }
    return this.i18n.translate('manufacturingTraceabilityReport.loadError');
  }
}
