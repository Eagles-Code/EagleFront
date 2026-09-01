import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { CurrencyAmountOnlyPipe } from '../../../core/currency';
import { DecimalFormatPipe } from '../../../core/currency';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {createToastErrorSignal, createTransientMessageSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, catchError, finalize, map, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { DisplayFormatService } from '../../../core/format/display-format.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { UnitLookupItem } from '../../../core/models/unit.model';
import type { BomRoutingSummaryDto } from '../../../core/manufacturing/bom-routing.model';
import { BomsService } from '../../../core/manufacturing/boms.service';
import { ProductsService } from '../../../core/products/products.service';
import { UnitsService } from '../../../core/units/units.service';
import {
  ProductionWorkOrderStatus,
  type ProductionOrderComponentDto,
  type ProductionOrderCostAnalysisDto,
  type ProductionOrderDetailDto,
  type ProductionOrderTimelineEventDto,
  type ProductionOrderTraceabilityDto,
  type ProductionWorkOrderDto,
} from '../../../core/manufacturing/production-order.model';
import { resolveProductionOrderErrorKey } from '../../../core/manufacturing/production-order-error.util';
import {
  authHasProductionOrderApprovePermission,
  authHasProductionOrderDeletePermission,
  authHasProductionOrderEditPermission,
  authHasProductionOrderViewPermission,
} from '../../../core/manufacturing/production-order-permissions';
import { ProductionOrdersService } from '../../../core/manufacturing/production-orders.service';
import {
  canCancelProductionOrder,
  canConfirmProductionOrder,
  canEditProductionOrder,
  canIssueMaterial,
  canManageByProducts,
  canReceiveProduction,
  canReleaseProductionOrder,
  formatProductionOrderDate,
  productionOrderStatusBadgeClass,
  productionOrderStatusLabelKey,
} from '../production-order.util';
import {
  computeTotalCostSharePercent,
  filterMaterialComponents,
  validateByProductDraft,
  wouldExceedTotalCostShare,
} from '../production-order-by-product.util';
import {
  buildOperationsTimelineSegments,
  buildProductionNotes,
  canCompleteWorkOrder,
  canPauseWorkOrder,
  canResumeWorkOrder,
  canStartWorkOrder,
  computeLocalOeeMetrics,
  computeOperationHoursRow,
  computeOrderHoursSummary,
  computeOrderProgress,
  findRoutingOperation,
  formatHours,
  productionWorkOrderStatusBadgeClass,
  productionWorkOrderStatusLabelKey,
  workCenterName,
} from '../production-work-order.util';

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
  formatProductionCostAmount,
  formatProductionCostVarianceAmount,
  productionCostCategoryIcon,
  productionCostCategoryLabelKey,
  productionCostInsightKey,
  productionCostRelativeUpdatedLabel,
  productionCostStatusBadgeClass,
  productionCostStatusLabelKey,
  productionCostSubLabelsText,
  productionCostTrendBarHeight,
  productionCostTrendMaxAmount,
  productionCostUtilizationBarWidth,
  productionCostUtilizationClass,
  productionCostVarianceClass,
} from '../production-order-cost.util';

type DetailTab = 'info' | 'operations' | 'components' | 'byProducts' | 'traceability' | 'costs';

@Component({
  selector: 'app-production-order-detail',
  imports: [RouterLink, TranslatePipe, DecimalPipe,
    DecimalFormatPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './production-order-detail.component.html',
  styleUrl: './production-order-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionOrderDetailComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly displayFormat = inject(DisplayFormatService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ProductionOrdersService);
  private readonly bomsApi = inject(BomsService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly tabLoading = signal(false);
  protected readonly actionBusy = signal(false);
  protected readonly workOrderBusyId = signal<string | null>(null);
  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<ProductionOrderDetailDto | null>(null);
  protected readonly routingSummary = signal<BomRoutingSummaryDto | null>(null);
  protected readonly activeTab = signal<DetailTab>('info');

  protected readonly components = signal<ProductionOrderComponentDto[]>([]);
  protected readonly byProducts = signal<ProductionOrderComponentDto[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly byProductDraftProductId = signal('');
  protected readonly byProductDraftQty = signal(0);
  protected readonly byProductDraftCostShare = signal(0);
  protected readonly byProductDraftUnitLabel = signal('');
  protected readonly editingByProductId = signal<string | null>(null);
  protected readonly byProductFormBusy = signal(false);
  protected readonly operations = signal<ProductionWorkOrderDto[]>([]);
  protected readonly costs = signal<ProductionOrderCostAnalysisDto | null>(null);
  protected readonly timeline = signal<ProductionOrderTimelineEventDto[]>([]);
  protected readonly traceability = signal<ProductionOrderTraceabilityDto[]>([]);
  protected readonly selectedTraceBatchId = signal<string | null>(null);
  protected readonly traceMovementFilter = signal<TraceabilityMovementStatus | 'all'>('all');
  protected readonly traceFlowZoom = signal(1);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly statusLabelKey = productionOrderStatusLabelKey;
  protected readonly statusBadgeClass = productionOrderStatusBadgeClass;
  protected readonly workOrderStatusLabelKey = productionWorkOrderStatusLabelKey;
  protected readonly workOrderStatusBadgeClass = productionWorkOrderStatusBadgeClass;
  protected readonly formatDate = formatProductionOrderDate;
  protected readonly formatHours = formatHours;

  protected readonly productSubtitle = computed(() => {
    const routing = this.routingSummary();
    if (!routing) {
      return '';
    }
    return this.i18n.lang() === 'en' ? routing.productNameEn : routing.productNameAr;
  });

  protected readonly orderProgress = computed(() => computeOrderProgress(this.operations()));

  protected readonly hoursSummary = computed(() => {
    const d = this.detail();
    const routing = this.routingSummary();
    if (!d) {
      return { plannedHours: 0, actualHours: 0, progressPercent: 0 };
    }
    return computeOrderHoursSummary(routing?.operations ?? [], this.operations(), d.plannedQty);
  });

  protected readonly timelineSegments = computed(() => {
    const d = this.detail();
    const routing = this.routingSummary();
    if (!d) {
      return [];
    }
    return buildOperationsTimelineSegments(
      this.operations(),
      routing?.operations ?? [],
      d.plannedQty,
      this.i18n.lang(),
    );
  });

  protected readonly oeeMetrics = computed(() => {
    const d = this.detail();
    if (!d) {
      return { availability: 0, performance: 0, quality: 0 };
    }
    return computeLocalOeeMetrics(this.operations(), d.plannedQty, d.actualProducedQty);
  });

  protected readonly productionNotes = computed(() =>
    buildProductionNotes(
      this.routingSummary()?.notes ?? [],
      this.timeline(),
      this.operations(),
      this.i18n.lang(),
    ),
  );

  protected readonly costTrendMax = computed(() =>
    productionCostTrendMaxAmount(this.costs()?.weeklyTrend ?? []),
  );

  protected readonly costTotalVarianceScore = computed(() => {
    const summary = this.costs()?.summary;
    if (!summary || summary.totalPlanned <= 0) {
      return 100;
    }
    return Math.round((summary.totalActual / summary.totalPlanned) * 1000) / 10;
  });

  protected readonly costFormatCtx = computed(() => ({
    lang: this.i18n.lang(),
    currencyCode: this.currencyFormat.defaultCurrencyCode(),
    fractionDigits: this.displayFormat.numberDecimalPlaces(),
  }));

  protected formatCostAmount(value: number): string {
    return formatProductionCostAmount(value, this.costFormatCtx());
  }

  protected formatCostVariance(value: number): string {
    return formatProductionCostVarianceAmount(value, this.costFormatCtx());
  }

  protected costUpdatedLabel(isoDate: string): string {
    return productionCostRelativeUpdatedLabel(isoDate, this.i18n);
  }

  protected costCategoryLabelKey = productionCostCategoryLabelKey;
  protected costCategoryIcon = productionCostCategoryIcon;
  protected costStatusBadgeClass = productionCostStatusBadgeClass;
  protected costStatusLabelKey = productionCostStatusLabelKey;
  protected costVarianceClass = productionCostVarianceClass;
  protected costUtilizationBarWidth = productionCostUtilizationBarWidth;
  protected costUtilizationClass = productionCostUtilizationClass;
  protected costSubLabelsText = productionCostSubLabelsText;
  protected costTrendBarHeight = productionCostTrendBarHeight;
  protected costInsightKey = productionCostInsightKey;

  protected contextBranchLabel(context: ProductionOrderCostAnalysisDto['context']): string {
    return this.i18n.lang() === 'en'
      ? context.branchNameEn || context.branchNameAr
      : context.branchNameAr || context.branchNameEn;
  }

  protected contextWorkCenterLabel(context: ProductionOrderCostAnalysisDto['context']): string {
    return this.i18n.lang() === 'en'
      ? context.workCenterNameEn || context.workCenterNameAr
      : context.workCenterNameAr || context.workCenterNameEn;
  }

  protected readonly traceabilitySummary = computed(() =>
    buildTraceabilitySummary(this.traceability(), this.detail(), this.i18n.lang()),
  );

  protected readonly traceabilityGraph = computed(() => {
    const routing = this.routingSummary();
    return buildTraceabilityGraph(this.traceability(), this.i18n.lang(), routing
      ? {
          productCode: routing.productCode,
          productNameAr: routing.productNameAr,
          productNameEn: routing.productNameEn,
        }
      : null);
  });

  protected readonly traceabilityMovementRows = computed(() =>
    buildTraceabilityMovementRows(
      this.traceability(),
      this.i18n.lang(),
      this.traceMovementFilter(),
    ),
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

  protected readonly operationsCount = computed(() => this.operations().length);

  protected readonly materialComponents = computed(() => filterMaterialComponents(this.components()));

  protected readonly totalCostSharePercent = computed(() => computeTotalCostSharePercent(this.byProducts()));

  protected readonly byProductsCountLabel = computed(() =>
    this.i18n.translate('manufacturingProductionOrderDetail.byProductsCount', {
      count: this.byProducts().length,
    }),
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingProductionOrderDetail.noPermission'), 'production-order-detail-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const tab = params.get('tab');
      const normalizedTab = tab === 'quality' ? 'traceability' : tab;
      if (
        normalizedTab === 'operations' ||
        normalizedTab === 'components' ||
        normalizedTab === 'byProducts' ||
        normalizedTab === 'traceability' ||
        normalizedTab === 'costs' ||
        normalizedTab === 'info'
      ) {
        this.activeTab.set(normalizedTab);
        this.loadTab(normalizedTab);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasProductionOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasProductionOrderEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasProductionOrderApprovePermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasProductionOrderDeletePermission(this.auth);
  }

  protected canEdit(): boolean {
    const d = this.detail();
    return !!d && canEditProductionOrder(d.status) && this.hasEditPermission();
  }

  protected canConfirm(): boolean {
    const d = this.detail();
    return !!d && canConfirmProductionOrder(d.status) && this.hasApprovePermission();
  }

  protected canRelease(): boolean {
    const d = this.detail();
    return !!d && canReleaseProductionOrder(d.status) && this.hasApprovePermission();
  }

  protected canCancel(): boolean {
    const d = this.detail();
    return !!d && canCancelProductionOrder(d.status) && this.hasDeletePermission();
  }

  protected canIssueMaterial(): boolean {
    const d = this.detail();
    return !!d && canIssueMaterial(d.status) && this.hasEditPermission();
  }

  protected canReceiveProduction(): boolean {
    const d = this.detail();
    return !!d && canReceiveProduction(d.status) && this.hasEditPermission();
  }

  protected canManageByProducts(): boolean {
    const d = this.detail();
    return !!d && canManageByProducts(d.status) && this.hasEditPermission();
  }

  protected canManageWorkOrders(): boolean {
    return this.hasEditPermission();
  }

  protected openMaterialIssue(): void {
    const id = this.publicId();
    if (!id || !this.canIssueMaterial()) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/production-orders', id, 'material-issue']);
  }

  protected openProductionReceipt(): void {
    const id = this.publicId();
    if (!id || !this.canReceiveProduction()) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/production-orders', id, 'production-receipt']);
  }

  protected back(): void {
    void this.router.navigate(['/app/manufacturing/production-operations']);
  }

  protected setTab(tab: DetailTab): void {
    this.activeTab.set(tab);
    this.loadTab(tab);
  }

  protected selectTraceNode(node: TraceabilityGraphNode): void {
    this.selectedTraceBatchId.set(node.batchPublicId);
  }

  protected setTraceMovementFilter(value: string): void {
    if (value === 'completed' || value === 'pending' || value === 'all') {
      this.traceMovementFilter.set(value);
    }
  }

  protected zoomTraceFlow(delta: number): void {
    const next = Math.min(1.5, Math.max(0.75, this.traceFlowZoom() + delta));
    const places = this.displayFormat.numberDecimalPlaces();
    const factor = 10 ** places;
    this.traceFlowZoom.set(Math.round(next * factor) / factor);
  }

  protected resetTraceFlowZoom(): void {
    this.traceFlowZoom.set(1);
  }

  protected traceMovementStatusClass(status: TraceabilityMovementStatus): string {
    return status === 'completed' ? 'mpod-trace-pill--ok' : 'mpod-trace-pill--pending';
  }

  protected traceMovementStatusKey(status: TraceabilityMovementStatus): string {
    return status === 'completed'
      ? 'manufacturingProductionOrderDetail.traceStatusCompleted'
      : 'manufacturingProductionOrderDetail.traceStatusPending';
  }

  protected tabOperationsLabel(): string {
    return this.i18n.translate('manufacturingProductionOrderDetail.tabOperationsCount', {
      count: this.operationsCount(),
    });
  }

  protected componentName(row: ProductionOrderComponentDto): string {
    return this.i18n.lang() === 'en' ? row.productNameEn : row.productNameAr;
  }

  protected displayProductLookup(product: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? product.nameEn : product.nameAr;
    return product.code?.trim() ? `${product.code} — ${name}` : name;
  }

  protected onByProductDraftProductChange(productId: string): void {
    this.byProductDraftProductId.set(productId);
    this.byProductDraftUnitLabel.set('');
    if (!productId.trim()) {
      return;
    }
    this.productsApi
      .getByPublicId(productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          const unit = this.units().find((u) => u.publicId === detail.baseUnitPublicId);
          const label = unit
            ? this.i18n.lang() === 'en'
              ? unit.nameEn
              : unit.nameAr
            : '—';
          this.byProductDraftUnitLabel.set(label);
        },
        error: () => this.byProductDraftUnitLabel.set('—'),
      });
  }

  protected resetByProductDraft(): void {
    this.editingByProductId.set(null);
    this.byProductDraftProductId.set('');
    this.byProductDraftQty.set(0);
    this.byProductDraftCostShare.set(0);
    this.byProductDraftUnitLabel.set('');
  }

  protected startEditByProduct(row: ProductionOrderComponentDto): void {
    if (!this.canManageByProducts()) {
      return;
    }
    this.editingByProductId.set(row.publicId);
    this.byProductDraftProductId.set(row.componentProductPublicId);
    this.byProductDraftQty.set(row.plannedQty);
    this.byProductDraftCostShare.set(row.costSharePercentage);
    this.byProductDraftUnitLabel.set(row.unitCode ?? '—');
  }

  protected saveByProduct(): void {
    if (!this.canManageByProducts() || this.byProductFormBusy()) {
      return;
    }
    const productId = this.byProductDraftProductId().trim();
    const plannedQty = Number(this.byProductDraftQty());
    const costSharePercentage = Number(this.byProductDraftCostShare());
    const validationKey = validateByProductDraft(productId, plannedQty, costSharePercentage);
    if (validationKey) {
      this.error.set(this.i18n.translate(validationKey));
      return;
    }
    if (
      wouldExceedTotalCostShare(this.byProducts(), costSharePercentage, this.editingByProductId())
    ) {
      this.error.set(
        this.i18n.translate('manufacturingProductionOrderDetail.byProductValidation.costShareTotalExceeded'),
      );
      return;
    }

    const id = this.publicId();
    if (!id) {
      return;
    }

    const editingId = this.editingByProductId();
    this.byProductFormBusy.set(true);
    const request$: Observable<void> = editingId
      ? this.api.updateByProduct(id, editingId, {
          plannedQty,
          costSharePercentage,
          destinationWarehousePublicId: null,
        })
      : this.api.addByProduct(id, {
          componentProductPublicId: productId,
          plannedQty,
          costSharePercentage,
          destinationWarehousePublicId: null,
        }).pipe(map(() => undefined));

    request$
      .pipe(finalize(() => this.byProductFormBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('manufacturingProductionOrderDetail.byProductSaved'));
          this.resetByProductDraft();
          this.reloadByProductsTab();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected deleteByProduct(row: ProductionOrderComponentDto): void {
    if (!this.canManageByProducts() || this.byProductFormBusy()) {
      return;
    }
    const msg = this.i18n.translate('manufacturingProductionOrderDetail.confirmDeleteByProduct');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    const id = this.publicId();
    if (!id) {
      return;
    }
    this.byProductFormBusy.set(true);
    this.api
      .removeByProduct(id, row.publicId)
      .pipe(finalize(() => this.byProductFormBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('manufacturingProductionOrderDetail.byProductDeleted'));
          if (this.editingByProductId() === row.publicId) {
            this.resetByProductDraft();
          }
          this.reloadByProductsTab();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected operationName(row: ProductionWorkOrderDto): string {
    return this.i18n.lang() === 'en' ? row.operationNameEn : row.operationNameAr;
  }

  protected operationHours(row: ProductionWorkOrderDto) {
    const d = this.detail();
    const routing = findRoutingOperation(this.routingSummary()?.operations ?? [], row);
    return computeOperationHoursRow(row, routing, d?.plannedQty ?? 0);
  }

  protected workCenterLabel(row: ProductionWorkOrderDto): string {
    return workCenterName(row, this.i18n.lang());
  }

  protected canStart(row: ProductionWorkOrderDto): boolean {
    const d = this.detail();
    return !!d && this.canManageWorkOrders() && canStartWorkOrder(row.status, d.status);
  }

  protected canPause(row: ProductionWorkOrderDto): boolean {
    return this.canManageWorkOrders() && canPauseWorkOrder(row.status);
  }

  protected canResume(row: ProductionWorkOrderDto): boolean {
    return this.canManageWorkOrders() && canResumeWorkOrder(row.status);
  }

  protected canComplete(row: ProductionWorkOrderDto): boolean {
    return this.canManageWorkOrders() && canCompleteWorkOrder(row.status);
  }

  protected isRowActive(row: ProductionWorkOrderDto): boolean {
    return row.status === ProductionWorkOrderStatus.InProgress;
  }

  protected isRowBlocked(row: ProductionWorkOrderDto): boolean {
    return row.status === ProductionWorkOrderStatus.Paused && this.operationHours(row).isOverdue;
  }

  protected printPage(): void {
    globalThis.print?.();
  }

  protected async sharePage(): Promise<void> {
    const url = globalThis.location?.href;
    if (!url) {
      return;
    }
    try {
      if (globalThis.navigator?.share) {
        await globalThis.navigator.share({ url, title: document.title });
        return;
      }
      await globalThis.navigator?.clipboard?.writeText(url);
      this.message.set(this.i18n.translate('manufacturingProductionOrderDetail.shareCopied'));
    } catch {
      /* user cancelled share */
    }
  }

  protected confirmOrder(): void {
    const id = this.publicId();
    if (!id || !this.canConfirm()) {
      return;
    }
    this.runAction(() => this.api.confirm(id, true));
  }

  protected releaseOrder(): void {
    const id = this.publicId();
    if (!id || !this.canRelease()) {
      return;
    }
    this.runAction(() => this.api.release(id));
  }

  protected cancelOrder(): void {
    const id = this.publicId();
    if (!id || !this.canCancel()) {
      return;
    }
    const msg = this.i18n.translate('manufacturingProductionOrderDetail.confirmCancel');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.runAction(() => this.api.cancel(id));
  }

  protected startWorkOrder(row: ProductionWorkOrderDto): void {
    this.runWorkOrderAction(row.publicId, () => this.api.startWorkOrder(this.publicId(), row.publicId));
  }

  protected pauseWorkOrder(row: ProductionWorkOrderDto): void {
    this.runWorkOrderAction(row.publicId, () => this.api.pauseWorkOrder(this.publicId(), row.publicId));
  }

  protected resumeWorkOrder(row: ProductionWorkOrderDto): void {
    this.runWorkOrderAction(row.publicId, () => this.api.resumeWorkOrder(this.publicId(), row.publicId));
  }

  protected completeWorkOrder(row: ProductionWorkOrderDto): void {
    this.runWorkOrderAction(row.publicId, () =>
      this.api.completeWorkOrder(this.publicId(), row.publicId, new Date().toISOString()),
    );
  }

  private load(): void {
    const id = this.publicId();
    if (!id || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.api
      .getByPublicId(id)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.detail.set(d);
          this.components.set(filterMaterialComponents(d.components ?? []));
          this.operations.set(d.workOrders ?? []);
          this.loadRouting(d.bomPublicId);
          this.loadTab(this.activeTab());
          this.api
            .getTimeline(id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (events) => this.timeline.set(events),
              error: () => undefined,
            });
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadRouting(bomPublicId: string): void {
    if (!bomPublicId) {
      this.routingSummary.set(null);
      return;
    }
    this.bomsApi
      .getRoutingSummary(bomPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => this.routingSummary.set(summary),
        error: () => this.routingSummary.set(null),
      });
  }

  private loadTab(tab: DetailTab): void {
    const id = this.publicId();
    if (!id) {
      return;
    }
    if (tab === 'info') {
      return;
    }
    if (tab === 'components') {
      const d = this.detail();
      if (d?.components?.length) {
        this.components.set(filterMaterialComponents(d.components));
        return;
      }
    }
    if (tab === 'byProducts' && this.canManageByProducts() && this.products().length === 0) {
      this.loadByProductLookups();
    }
    if (tab === 'operations') {
      const d = this.detail();
      if (d?.workOrders?.length) {
        this.operations.set(d.workOrders);
      }
    }

    this.tabLoading.set(true);
    let request: Observable<
      ProductionWorkOrderDto[] | ProductionOrderComponentDto[] | ProductionOrderCostAnalysisDto | ProductionOrderTraceabilityDto[]
    >;
    if (tab === 'operations') {
      request = this.api.getOperations(id);
    } else if (tab === 'components') {
      request = this.api.getComponents(id);
    } else if (tab === 'byProducts') {
      request = this.api.getByProducts(id);
    } else if (tab === 'costs') {
      request = this.api.getCostAnalysis(id);
    } else if (tab === 'traceability') {
      request = this.api.getTraceability(id);
    } else {
      return;
    }

    request
      .pipe(finalize(() => this.tabLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          if (tab === 'operations') {
            this.operations.set(data as ProductionWorkOrderDto[]);
          } else if (tab === 'components') {
            this.components.set(filterMaterialComponents(data as ProductionOrderComponentDto[]));
          } else if (tab === 'byProducts') {
            this.byProducts.set(data as ProductionOrderComponentDto[]);
          } else if (tab === 'costs') {
            this.costs.set(data as ProductionOrderCostAnalysisDto);
          } else if (tab === 'traceability') {
            const rows = data as ProductionOrderTraceabilityDto[];
            this.traceability.set(rows);
            if (!this.selectedTraceBatchId() && rows.length > 0) {
              this.selectedTraceBatchId.set(rows[0].componentBatchPublicId);
            }
          }
        },
        error: () => undefined,
      });
  }

  private reloadByProductsTab(): void {
    const id = this.publicId();
    if (!id) {
      return;
    }
    this.api
      .getByProducts(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.byProducts.set(rows),
        error: () => undefined,
      });
  }

  private loadByProductLookups(): void {
    this.productsApi
      .lookup({ includeInactive: false })
      .pipe(catchError(() => of([] as ProductLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.products.set(rows),
      });
    this.unitsApi
      .lookup()
      .pipe(catchError(() => of([] as UnitLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.units.set(rows),
      });
  }

  private runAction(action: () => Observable<unknown>): void {
    this.actionBusy.set(true);
    action()
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('manufacturingProductionOrderDetail.actionSuccess'));
          this.load();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private runWorkOrderAction(workOrderId: string, action: () => Observable<void>): void {
    if (!this.publicId() || this.workOrderBusyId()) {
      return;
    }
    this.workOrderBusyId.set(workOrderId);
    action()
      .pipe(finalize(() => this.workOrderBusyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('manufacturingProductionOrderDetail.actionSuccess'));
          this.load();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    const key = resolveProductionOrderErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('manufacturingProductionOrderDetail.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
