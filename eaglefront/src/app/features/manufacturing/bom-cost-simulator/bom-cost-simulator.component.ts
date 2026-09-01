import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {createToastErrorSignal, createTransientMessageSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { DisplayFormatService } from '../../../core/format/display-format.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { BomStatus } from '../../../core/manufacturing/bom.model';
import type {
  BomCostSimulationListItemDto,
  BomCostSimulatorLineDto,
  BomCostSimulatorResultDto,
  BomListItemDto,
  BomMaterialUnitCostOverridePayload,
} from '../../../core/manufacturing/bom.model';
import { BomsService } from '../../../core/manufacturing/boms.service';
import { authHasManufacturingReportViewPermission } from '../../../core/manufacturing/manufacturing-report-permissions';
import {
  bomCostSimulatorBomLabel,
  bomCostSimulatorChartBarHeight,
  bomCostSimulatorDistributionMax,
  bomCostSimulatorExportCsv,
  bomCostSimulatorFormatMoney,
  bomCostSimulatorFormatPercent,
  bomCostSimulatorInsightClass,
  bomCostSimulatorInsightText,
  bomCostSimulatorInventoryBadgeClass,
  bomCostSimulatorInventoryLabelKey,
  bomCostSimulatorLocalizedName,
  bomCostSimulatorOperationsTotal,
  bomCostSimulatorSuggestedSalePrice,
  bomCostSimulatorTrendClass,
} from './bom-cost-simulator.util';

interface PriceDraftRow {
  componentProductPublicId: string;
  componentProductCode: string;
  nameAr: string;
  nameEn: string;
  unitCost: number;
}

@Component({
  selector: 'app-bom-cost-simulator',
  imports: [TranslatePipe, DecimalPipe, DatePipe, FormsModule],
  templateUrl: './bom-cost-simulator.component.html',
  styleUrl: './bom-cost-simulator.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BomCostSimulatorComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly displayFormat = inject(DisplayFormatService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly bomsApi = inject(BomsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly bomOptions = signal<BomListItemDto[]>([]);
  protected readonly selectedBomPublicId = signal<string>('');
  protected readonly quantity = signal(1);
  protected readonly result = signal<BomCostSimulatorResultDto | null>(null);
  protected readonly savedSimulations = signal<BomCostSimulationListItemDto[]>([]);
  protected readonly priceDialogOpen = signal(false);
  protected readonly priceDrafts = signal<PriceDraftRow[]>([]);
  protected readonly activeOverrides = signal<BomMaterialUnitCostOverridePayload[]>([]);
  protected readonly saveName = signal('');
  protected readonly successMessage = createTransientMessageSignal(this.destroyRef);

  protected readonly selectedBom = computed(() =>
    this.bomOptions().find((b) => b.publicId === this.selectedBomPublicId()) ?? null,
  );

  protected readonly distributionMax = computed(() => {
    const distribution = this.result()?.costDistribution;
    return distribution ? bomCostSimulatorDistributionMax(distribution) : 1;
  });

  protected readonly operationsTotal = computed(() => {
    const data = this.result();
    return data ? bomCostSimulatorOperationsTotal(data) : 0;
  });

  protected readonly suggestedSalePrice = computed(() => {
    const data = this.result();
    return data ? bomCostSimulatorSuggestedSalePrice(data) : null;
  });

  protected readonly materialLines = computed(() =>
    (this.result()?.lines ?? []).filter((line) => !line.isByProduct),
  );

  protected readonly localizedName = bomCostSimulatorLocalizedName;
  protected readonly formatPercent = bomCostSimulatorFormatPercent;
  protected readonly trendClass = bomCostSimulatorTrendClass;
  protected readonly inventoryBadgeClass = bomCostSimulatorInventoryBadgeClass;
  protected readonly inventoryLabelKey = bomCostSimulatorInventoryLabelKey;
  protected readonly chartBarHeight = bomCostSimulatorChartBarHeight;
  protected readonly insightClass = bomCostSimulatorInsightClass;
  protected readonly insightText = bomCostSimulatorInsightText;
  protected readonly bomLabel = bomCostSimulatorBomLabel;

  private readonly costFormatCtx = computed(() => ({
    lang: this.i18n.lang(),
    currencyCode: this.currencyFormat.defaultCurrencyCode(),
    fractionDigits: this.displayFormat.numberDecimalPlaces(),
  }));

  protected formatMoney(value: number): string {
    return bomCostSimulatorFormatMoney(value, this.costFormatCtx());
  }

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingBomCostSimulator.noPermission'), 'bom-cost-simulator-perm-0');
      }
    });

    afterNextRender(() => this.bootstrap());
  }

  protected hasViewPermission(): boolean {
    return authHasManufacturingReportViewPermission(this.auth);
  }

  protected onBomChange(publicId: string): void {
    this.selectedBomPublicId.set(publicId);
    const bom = this.bomOptions().find((b) => b.publicId === publicId);
    if (bom) {
      this.quantity.set(Math.max(bom.yieldQty || 1, 0.0001));
    }
    this.activeOverrides.set([]);
    this.loadSimulation();
    this.loadSavedSimulations();
  }

  protected onQuantityChange(raw: string): void {
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0) {
      this.quantity.set(value);
    }
  }

  protected refresh(): void {
    this.loadSimulation();
  }

  protected exportCsv(): void {
    const data = this.result();
    if (!data) {
      return;
    }
    bomCostSimulatorExportCsv(data, this.i18n);
  }

  protected openPriceDialog(): void {
    const data = this.result();
    if (!data) {
      return;
    }
    const overrideMap = new Map(
      this.activeOverrides().map((item) => [item.componentProductPublicId, item.unitCost]),
    );
    this.priceDrafts.set(
      this.materialLines().map((line) => ({
        componentProductPublicId: line.componentProductPublicId,
        componentProductCode: line.componentProductCode,
        nameAr: line.componentProductNameAr,
        nameEn: line.componentProductNameEn,
        unitCost: overrideMap.get(line.componentProductPublicId) ?? line.unitCost,
      })),
    );
    this.priceDialogOpen.set(true);
  }

  protected closePriceDialog(): void {
    this.priceDialogOpen.set(false);
  }

  protected updateDraftUnitCost(index: number, raw: string): void {
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      return;
    }
    this.priceDrafts.update((rows) =>
      rows.map((row, i) => (i === index ? { ...row, unitCost: value } : row)),
    );
  }

  protected applyPriceOverrides(): void {
    const overrides = this.priceDrafts().map((row) => ({
      componentProductPublicId: row.componentProductPublicId,
      unitCost: row.unitCost,
    }));
    this.activeOverrides.set(overrides);
    this.priceDialogOpen.set(false);
    this.loadSimulation(true);
  }

  protected clearPriceOverrides(): void {
    this.activeOverrides.set([]);
    this.priceDialogOpen.set(false);
    this.loadSimulation();
  }

  protected saveSimulation(): void {
    const data = this.result();
    const branchId = this.tokenStore.getBranchPublicId();
    if (!data || !branchId || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.bomsApi
      .saveCostSimulation({
        branchPublicId: branchId,
        bomPublicId: data.bomPublicId,
        quantity: data.quantity,
        name: this.saveName().trim() || null,
        snapshot: data,
        overridesJson:
          this.activeOverrides().length > 0 ? JSON.stringify(this.activeOverrides()) : null,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.successMessage.set(this.i18n.translate('manufacturingBomCostSimulator.saveSuccess'));
          this.saveName.set('');
          this.loadSavedSimulations();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected loadSavedSnapshot(publicId: string): void {
    if (!publicId) {
      return;
    }
    this.loading.set(true);
    this.bomsApi
      .getCostSimulation(publicId)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (detail) => {
          this.selectedBomPublicId.set(detail.bomPublicId);
          this.quantity.set(detail.quantity);
          this.result.set(detail.snapshot);
          if (detail.overridesJson) {
            try {
              this.activeOverrides.set(JSON.parse(detail.overridesJson));
            } catch {
              this.activeOverrides.set([]);
            }
          } else {
            this.activeOverrides.set([]);
          }
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private bootstrap(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.bomsApi
      .listPaged({ pageNumber: 1, pageSize: 200, status: BomStatus.Approved })
      .pipe(
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of({ items: [], pageNumber: 1, pageSize: 200, totalCount: 0 });
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.bomOptions.set(page.items);
        const first = page.items[0];
        if (first) {
          this.selectedBomPublicId.set(first.publicId);
          this.quantity.set(Math.max(first.yieldQty || 1, 0.0001));
          this.loadSimulation();
          this.loadSavedSimulations();
        }
      });
  }

  private loadSimulation(useOverrides = false): void {
    const bomId = this.selectedBomPublicId();
    const branchId = this.tokenStore.getBranchPublicId();
    if (!bomId) {
      this.result.set(null);
      return;
    }

    this.loading.set(true);
    const qty = this.quantity();
    const overrides = this.activeOverrides();

    const request$ =
      useOverrides && overrides.length > 0
        ? this.bomsApi.calculateCostSimulator({
            bomPublicId: bomId,
            quantity: qty,
            branchPublicId: branchId,
            materialUnitCostOverrides: overrides,
          })
        : this.bomsApi.getCostSimulator(bomId, qty, { branchPublicId: branchId });

    request$
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (data) => this.result.set(data),
        error: (err) => {
          this.result.set(null);
          this.error.set(this.resolveError(err));
        },
      });
  }

  private loadSavedSimulations(): void {
    const branchId = this.tokenStore.getBranchPublicId();
    const bomId = this.selectedBomPublicId();
    if (!branchId) {
      this.savedSimulations.set([]);
      return;
    }

    this.bomsApi
      .listCostSimulations({
        branchPublicId: branchId,
        bomPublicId: bomId || null,
        pageNumber: 1,
        pageSize: 20,
      })
      .pipe(
        catchError(() => of({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0 })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => this.savedSimulations.set(page.items));
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('manufacturingBomCostSimulator.errorForbidden');
    }
    return this.i18n.translate('manufacturingBomCostSimulator.errorGeneric');
  }

  protected inventoryLabel(line: BomCostSimulatorLineDto): string {
    const key = this.inventoryLabelKey(line);
    if (line.inventoryStatus === 2 || line.inventoryStatus === 3) {
      return this.i18n.translate(key, { qty: String(line.availableQty ?? 0) });
    }
    return this.i18n.translate(key);
  }

  protected lineIndent(level: number): string {
    return `${Math.max(0, level) * 1.25}rem`;
  }
}
