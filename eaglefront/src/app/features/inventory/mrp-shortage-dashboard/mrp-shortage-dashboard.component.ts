import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { ManufacturingMrpService } from '../../../core/manufacturing/manufacturing-mrp.service';
import {
  authHasManufacturingReportExportPermission,
  authHasManufacturingReportViewPermission,
} from '../../../core/manufacturing/manufacturing-report-permissions';
import {
  MrpShortageStatusFilter,
  type MrpShortageDashboardDto,
  type MrpShortageRowDto,
  type MrpShortageStatusFilterValue,
} from '../../../core/manufacturing/mrp-shortage-dashboard.model';
import {
  ReorderingActionType,
  type ReorderingActionTypeValue,
} from '../../../core/manufacturing/reordering-rule.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import {
  mrpShortageActionClass,
  mrpShortageBalanceClass,
  mrpShortageDayLabel,
  mrpShortageDownloadCsv,
  mrpShortageExportCsv,
  mrpShortageForecastBarHeight,
  mrpShortageForecastChartMax,
  mrpShortageLocalizedName,
  mrpShortageProductTypeLabelKey,
} from './mrp-shortage-dashboard.util';
import { StyleVariantService } from '../../../core/theme/style-variant.service';
import { isModernDashboardStyle } from '../../../core/theme/appearance.util';
import { LumBarChartComponent } from '../../../core/dashboard/luminous/lum-bar-chart.component';
import { LumKpiCardComponent } from '../../../core/dashboard/luminous/lum-kpi-card.component';
import { type LumChartBar } from '../../../core/dashboard/luminous/lum-chart.util';

interface MrpShortageDisplayRow extends MrpShortageRowDto {
  productLabel: string;
  warehouseLabel: string;
}

@Component({
  selector: 'app-mrp-shortage-dashboard',
  imports: [TranslatePipe, DecimalPipe, RouterLink, LumKpiCardComponent, LumBarChartComponent],
  templateUrl: './mrp-shortage-dashboard.component.html',
  styleUrl: './mrp-shortage-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MrpShortageDashboardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(ManufacturingMrpService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly styleVariant = inject(StyleVariantService);

  protected readonly ReorderingActionType = ReorderingActionType;
  protected readonly MrpShortageStatusFilter = MrpShortageStatusFilter;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly warehouseFilter = signal('');
  protected readonly shortageStatusFilter = signal<MrpShortageStatusFilterValue>(
    MrpShortageStatusFilter.BelowMinimum,
  );
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(true);
  protected readonly dashboard = signal<MrpShortageDashboardDto | null>(null);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);

  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly displayRows = computed((): MrpShortageDisplayRow[] => {
    const data = this.dashboard();
    if (!data) {
      return [];
    }
    const whMap = new Map(
      this.warehouses().map((w) => [normalizeGuidString(w.publicId), w] as const),
    );
    const langEn = this.i18n.lang() === 'en';
    return data.items.items.map((row) => {
      const wh = whMap.get(normalizeGuidString(row.warehousePublicId));
      const warehouseLabel = wh
        ? langEn
          ? wh.nameEn || wh.code
          : wh.nameAr || wh.code
        : row.warehouseCode || '—';
      return {
        ...row,
        productLabel: mrpShortageLocalizedName(this.i18n, row.productNameAr, row.productNameEn),
        warehouseLabel,
      };
    });
  });

  protected readonly pageSlice = computed(() => {
    const data = this.dashboard();
    const total = data?.items.totalCount ?? 0;
    const idx = this.pageIndex();
    const slice = this.displayRows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * this.pageSize + 1;
    const to = Math.min(total, (idx + 1) * this.pageSize);
    return { from, to, idx, slice };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.dashboard()?.items.totalPages ?? 0;
    if (n <= 0) {
      return [];
    }
    const maxButtons = 7;
    if (n <= maxButtons) {
      return Array.from({ length: n }, (_, i) => i + 1);
    }
    const current = this.pageSlice().idx + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(n, start + maxButtons - 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  protected readonly forecastChartMax = computed(() =>
    mrpShortageForecastChartMax(this.dashboard()?.weeklyForecast ?? []),
  );

  protected readonly localizedName = mrpShortageLocalizedName;
  protected readonly dayLabel = mrpShortageDayLabel;
  protected readonly balanceClass = mrpShortageBalanceClass;
  protected readonly actionClass = mrpShortageActionClass;
  protected readonly productTypeLabelKey = mrpShortageProductTypeLabelKey;
  protected readonly forecastBarHeight = mrpShortageForecastBarHeight;
  protected readonly isLuminous = computed(() => isModernDashboardStyle(this.styleVariant.variant()));

  protected forecastBars(): LumChartBar[] {
    return (this.dashboard()?.weeklyForecast ?? []).map((point) => ({
      label: this.dayLabel(this.i18n, point),
      value: point.shortageQty,
    }));
  }

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryMrpShortageDashboard.noPermission'), 'mrp-shortage-dashboard-perm-0');
      }
    });

    afterNextRender(() => {
      this.loadWarehouses();
      this.load();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasManufacturingReportViewPermission(this.auth);
  }

  protected hasExportPermission(): boolean {
    return authHasManufacturingReportExportPermission(this.auth);
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.pageIndex.set(0);
      this.load();
    }, 350);
  }

  protected onWarehouseChange(value: string): void {
    this.warehouseFilter.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  protected onShortageStatusChange(value: string): void {
    const parsed = Number(value);
    if (
      parsed === MrpShortageStatusFilter.All ||
      parsed === MrpShortageStatusFilter.BelowMinimum ||
      parsed === MrpShortageStatusFilter.ZeroStock
    ) {
      this.shortageStatusFilter.set(parsed);
      this.pageIndex.set(0);
      this.load();
    }
  }

  protected refresh(): void {
    this.load();
  }

  protected goToPage(page: number): void {
    const totalPages = this.dashboard()?.items.totalPages ?? 0;
    if (page < 1 || page > totalPages || page === this.pageIndex() + 1) {
      return;
    }
    this.pageIndex.set(page - 1);
    this.load();
  }

  protected actionTypeLabelKey(actionType: ReorderingActionTypeValue): string {
    return actionType === ReorderingActionType.CreateProductionOrder
      ? 'inventoryMrpShortageDashboard.actionMo'
      : 'inventoryMrpShortageDashboard.actionPo';
  }

  protected exportReport(): void {
    const data = this.dashboard();
    if (!data || !this.hasExportPermission()) {
      return;
    }

    const headers = [
      this.i18n.translate('inventoryMrpShortageDashboard.exportColCode'),
      this.i18n.translate('inventoryMrpShortageDashboard.exportColProduct'),
      this.i18n.translate('inventoryMrpShortageDashboard.exportColWarehouse'),
      this.i18n.translate('inventoryMrpShortageDashboard.exportColBalance'),
      this.i18n.translate('inventoryMrpShortageDashboard.exportColMin'),
      this.i18n.translate('inventoryMrpShortageDashboard.exportColRequired'),
      this.i18n.translate('inventoryMrpShortageDashboard.exportColAction'),
    ];

    const csv = mrpShortageExportCsv(data.items.items, this.i18n, headers);
    mrpShortageDownloadCsv(`mrp-shortage-dashboard-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  private loadWarehouses(): void {
    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId) {
      return;
    }

    this.warehousesApi
      .lookup({ includeInactive: false })
      .pipe(
        catchError(() => of([] as WarehouseLookupItem[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.warehouses.set(items));
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('inventoryMrpShortageDashboard.noBranch'));
      return;
    }

    this.loading.set(true);
    this.api
      .getShortageDashboard({
        branchPublicId: branchId,
        warehousePublicId: this.warehouseFilter() || null,
        search: this.searchInput().trim() || null,
        shortageStatus: this.shortageStatusFilter(),
        pageNumber: this.pageIndex() + 1,
        pageSize: this.pageSize,
      })
      .pipe(
        catchError((err: unknown) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((data) => this.dashboard.set(data));
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('inventoryMrpShortageDashboard.errorForbidden');
    }
    return this.i18n.translate('inventoryMrpShortageDashboard.loadError');
  }
}
