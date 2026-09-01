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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import {catchError, finalize, switchMap, startWith } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { BranchesService } from '../../../core/branches/branches.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { InventoryBalancesService } from '../../../core/inventory/inventory-balances.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { BomType, type ExplodedBomLineDto, type ResolvedBomDto } from '../../../core/manufacturing/bom.model';
import { resolveBomErrorKey } from '../../../core/manufacturing/bom-error.util';
import { BomsService } from '../../../core/manufacturing/boms.service';
import { resolveProductionOrderErrorKey } from '../../../core/manufacturing/production-order-error.util';
import { authHasProductionOrderCreatePermission } from '../../../core/manufacturing/production-order-permissions';
import { ProductionOrdersService } from '../../../core/manufacturing/production-orders.service';
import type { BranchListItemDto } from '../../../core/models/branch.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { UnitLookupItem } from '../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { ProductsService } from '../../../core/products/products.service';
import { UnitsService } from '../../../core/units/units.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { productionOrderProductName } from '../production-order.util';

interface BomPreviewRow extends ExplodedBomLineDto {
  unitLabel: string;
  availableQty: number | null;
  stockClass: 'ok' | 'low' | 'unknown';
}

@Component({
  selector: 'app-production-order-wizard',
  imports: [ReactiveFormsModule, TranslatePipe, DecimalPipe, FormFieldFooterComponent,
    AppDateInputComponent,
  ],
  templateUrl: './production-order-wizard.component.html',
  styleUrl: './production-order-wizard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionOrderWizardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly productionOrdersApi = inject(ProductionOrdersService);
  private readonly bomsApi = inject(BomsService);
  private readonly productsApi = inject(ProductsService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly unitsApi = inject(UnitsService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly balancesApi = inject(InventoryBalancesService);

  protected readonly showFieldErrors = signal(false);
  protected readonly step = signal(1);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly bomLoading = signal(false);
  protected readonly bomWarning = signal<string | null>(null);

  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly resolvedBom = signal<ResolvedBomDto | null>(null);
  protected readonly bomLines = signal<BomPreviewRow[]>([]);
  protected readonly estimatedHours = signal<number | null>(null);

  protected readonly step2Form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    plannedQty: [1, [Validators.required, Validators.min(0.0001)]],
    plannedStartDate: [''],
    plannedEndDate: [''],
    sourceWarehousePublicId: ['', Validators.required],
    targetWarehousePublicId: ['', Validators.required],
    costCenterPublicId: [''],
  });

  protected readonly plannedStartDateValue = toSignal(
    this.step2Form.controls.plannedStartDate.valueChanges.pipe(startWith(this.step2Form.controls.plannedStartDate.value)),
    { initialValue: this.step2Form.controls.plannedStartDate.value },
  );

  protected readonly step1Form = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
  });

  protected readonly selectedProduct = computed(() => {
    const id = this.step1Form.controls.productPublicId.value.trim();
    return this.products().find((p) => p.publicId === id) ?? null;
  });

  protected readonly bomLabel = computed(() => {
    const bom = this.resolvedBom();
    if (!bom) {
      return '—';
    }
    const product = this.selectedProduct();
    const code = product?.code?.trim() || '';
    return code ? `${code}/${String(bom.version).padStart(4, '0')}` : `BOM v${bom.version}`;
  });

  constructor() {
    effect(() => {
      if (!this.hasCreatePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingProductionOrderWizard.noPermission'), 'production-order-wizard-perm-0');
      }
    });

    this.step1Form.controls.productPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((productId) => {
        if (productId?.trim()) {
          this.loadBomForProduct(productId.trim());
        } else {
          this.resolvedBom.set(null);
          this.bomLines.set([]);
          this.estimatedHours.set(null);
          this.bomWarning.set(null);
        }
      });

    this.step2Form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => {
        this.loadWarehousesForBranch(branchId);
      });

    this.step2Form.controls.sourceWarehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshStockBalances());

    this.step2Form.controls.plannedQty.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((qty) => {
        const bom = this.resolvedBom();
        if (bom && qty > 0) {
          this.loadExplodedLines(bom.publicId, qty);
          this.loadEstimatedHours(bom.publicId, qty);
        }
      });

    afterNextRender(() => this.loadLookups());
  }

  protected hasCreatePermission(): boolean {
    return authHasProductionOrderCreatePermission(this.auth);
  }

  protected productLabel(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${p.code} — ${name}` : name;
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${w.code} — ${name}` : name;
  }

  protected costCenterLabel(c: CostCenterLookupDto): string {
    return this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
  }

  protected componentName(row: BomPreviewRow): string {
    return this.i18n.lang() === 'en' ? row.componentProductNameEn : row.componentProductNameAr;
  }

  protected summaryProductName(): string {
    const p = this.selectedProduct();
    if (!p) {
      return '—';
    }
    return productionOrderProductName(
      { productCode: p.code, productNameAr: p.nameAr, productNameEn: p.nameEn },
      this.i18n.lang(),
    );
  }

  protected closeWizard(): void {
    void this.router.navigate(['/app/manufacturing/production-orders']);
  }

  protected goToStep(target: number): void {
    if (target < this.step()) {
      this.step.set(target);
    }
  }

  protected selectedWarehouseLabel(publicId: string): string {
    const w = this.warehouses().find((item) => item.publicId === publicId);
    return w ? this.warehouseLabel(w) : '—';
  }

  protected saveDraft(): void {
    this.persist(false);
  }

  protected prevStep(): void {
    this.step.update((s) => Math.max(1, s - 1));
  }

  protected nextStep(): void {
    if (this.step() === 1) {
      if (!this.validateStep1()) {
        return;
      }
      this.step.set(2);
      return;
    }
    if (this.step() === 2) {
      if (!this.validateStep2()) {
        return;
      }
      this.refreshStockBalances();
      this.step.set(3);
    }
  }

  protected confirmAndIssue(): void {
    this.persist(true);
  }

  private validateStep1(): boolean {
    if (this.step1Form.invalid) {
      this.showFieldErrors.set(true);
      revealFormValidationErrors(this.step1Form);
      return false;
    }
    if (!this.resolvedBom()) {
      this.error.set(this.i18n.translate('manufacturingProductionOrderWizard.bomRequired'));
      return false;
    }
    return true;
  }

  private validateStep2(): boolean {
    if (this.step2Form.invalid) {
      this.showFieldErrors.set(true);
      revealFormValidationErrors(this.step2Form);
      return false;
    }
    return true;
  }

  private persist(confirmAfterCreate: boolean): void {
    if (!this.hasCreatePermission() || !this.validateStep1() || !this.validateStep2()) {
      return;
    }
    const v1 = this.step1Form.getRawValue();
    const v2 = this.step2Form.getRawValue();
    this.saving.set(true);
    this.productionOrdersApi
      .create({
        branchPublicId: v2.branchPublicId.trim(),
        productPublicId: v1.productPublicId.trim(),
        sourceWarehousePublicId: v2.sourceWarehousePublicId.trim(),
        targetWarehousePublicId: v2.targetWarehousePublicId.trim(),
        plannedQty: Number(v2.plannedQty),
        plannedStartDate: v2.plannedStartDate.trim() || null,
        plannedEndDate: v2.plannedEndDate.trim() || null,
        costCenterPublicId: v2.costCenterPublicId.trim() || null,
      })
      .pipe(
        switchMap((publicId) => {
          if (!confirmAfterCreate) {
            return of({ publicId, confirmed: false });
          }
          return this.productionOrdersApi.confirm(publicId, true).pipe(
            catchError((err: unknown) => {
              if (err instanceof ApiBusinessError) {
                const key = resolveProductionOrderErrorKey(err);
                if (key === 'manufacturingProductionOrderErrors.insufficientStock') {
                  const retry = globalThis.confirm?.(
                    this.i18n.translate('manufacturingProductionOrderWizard.confirmDespiteShortage'),
                  );
                  if (retry) {
                    return this.productionOrdersApi.confirm(publicId, false).pipe(
                      switchMap(() => of({ publicId, confirmed: true, hadShortages: true })),
                    );
                  }
                }
              }
              throw err;
            }),
            switchMap(() => of({ publicId, confirmed: true, hadShortages: false })),
          );
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ publicId }) => {
          void this.router.navigate(['/app/manufacturing/production-orders', publicId]);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadLookups(): void {
    if (!this.hasCreatePermission()) {
      this.loading.set(false);
      return;
    }
    forkJoin({
      products: this.productsApi.lookup().pipe(catchError(() => of([] as ProductLookupItem[]))),
      branches: this.branchesApi.listPaged({ pageNumber: 1, pageSize: 200 }).pipe(
        catchError(() =>
          of({ items: [] as BranchListItemDto[], pageNumber: 1, pageSize: 200, totalCount: 0, totalPages: 0 }),
        ),
      ),
      units: this.unitsApi.lookup().pipe(catchError(() => of([] as UnitLookupItem[]))),
      costCenters: this.costCentersApi.lookup().pipe(catchError(() => of([] as CostCenterLookupDto[]))),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ products, branches, units, costCenters }) => {
        this.products.set(products);
        this.branches.set(branches.items ?? []);
        this.units.set(units);
        this.costCenters.set(costCenters);
        const defaultBranch = branches.items?.[0]?.publicId;
        if (defaultBranch) {
          this.step2Form.patchValue({ branchPublicId: defaultBranch });
        }
      });
  }

  private loadWarehousesForBranch(branchPublicId: string): void {
    const branchId = branchPublicId?.trim();
    if (!branchId) {
      this.warehouses.set([]);
      return;
    }
    this.warehousesApi
      .lookup({ branchPublicId: branchId, includeInactive: false })
      .pipe(catchError(() => of([] as WarehouseLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.warehouses.set(list);
        const currentSource = this.step2Form.controls.sourceWarehousePublicId.value;
        const currentTarget = this.step2Form.controls.targetWarehousePublicId.value;
        if (!list.some((w) => w.publicId === currentSource)) {
          this.step2Form.patchValue({ sourceWarehousePublicId: list[0]?.publicId ?? '' });
        }
        if (!list.some((w) => w.publicId === currentTarget)) {
          this.step2Form.patchValue({ targetWarehousePublicId: list[1]?.publicId ?? list[0]?.publicId ?? '' });
        }
      });
  }

  private loadBomForProduct(productPublicId: string): void {
    const asOfDate = this.step2Form.controls.plannedStartDate.value.trim() || null;
    this.bomLoading.set(true);
    this.bomWarning.set(null);
    this.bomsApi
      .resolve(productPublicId, { asOfDate, bomType: BomType.Production })
      .pipe(
        switchMap((bom) => {
          this.resolvedBom.set(bom);
          const qty = Number(this.step2Form.controls.plannedQty.value) || 1;
          return forkJoin({
            bom: of(bom),
            lines: this.bomsApi.explodePreview(bom.publicId, qty, asOfDate).pipe(catchError(() => of([]))),
            detail: this.bomsApi.getByPublicId(bom.publicId).pipe(catchError(() => of(null))),
          });
        }),
        finalize(() => this.bomLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ bom, lines, detail }) => {
          this.bomWarning.set(null);
          this.resolvedBom.set(bom);
          this.applyBomLines(lines);
          if (detail?.operations?.length) {
            const qty = Number(this.step2Form.controls.plannedQty.value) || 1;
            const totalMinutes = detail.operations.reduce(
              (sum, op) => sum + op.setupTimeMinutes + op.runTimeMinutesPerUnit * qty,
              0,
            );
            this.estimatedHours.set(Math.round((totalMinutes / 60) * 10) / 10);
          } else {
            this.estimatedHours.set(null);
          }
          this.refreshStockBalances();
        },
        error: (err: unknown) => {
          this.resolvedBom.set(null);
          this.bomLines.set([]);
          this.bomWarning.set(this.resolveBomLoadError(err));
        },
      });
  }

  private loadExplodedLines(bomPublicId: string, quantity: number): void {
    const asOfDate = this.step2Form.controls.plannedStartDate.value.trim() || null;
    this.bomsApi
      .explodePreview(bomPublicId, quantity, asOfDate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lines) => {
          this.applyBomLines(lines);
          this.refreshStockBalances();
        },
        error: () => undefined,
      });
  }

  private loadEstimatedHours(bomPublicId: string, quantity: number): void {
    this.bomsApi
      .getByPublicId(bomPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          if (!detail.operations?.length) {
            this.estimatedHours.set(null);
            return;
          }
          const totalMinutes = detail.operations.reduce(
            (sum, op) => sum + op.setupTimeMinutes + op.runTimeMinutesPerUnit * quantity,
            0,
          );
          this.estimatedHours.set(Math.round((totalMinutes / 60) * 10) / 10);
        },
        error: () => this.estimatedHours.set(null),
      });
  }

  private applyBomLines(lines: ExplodedBomLineDto[]): void {
    const unitMap = new Map(this.units().map((u) => [u.publicId, u]));
    const lang = this.i18n.lang();
    const preview: BomPreviewRow[] = lines
      .filter((line) => !line.isByProduct)
      .map((line) => {
        const unit = unitMap.get(line.unitPublicId);
        const unitLabel = unit ? (lang === 'en' ? unit.nameEn : unit.nameAr) : '—';
        return {
          ...line,
          unitLabel,
          availableQty: null,
          stockClass: 'unknown' as const,
        };
      });
    this.bomLines.set(preview);
  }

  private refreshStockBalances(): void {
    const warehouseId = this.step2Form.controls.sourceWarehousePublicId.value.trim();
    const lines = this.bomLines();
    if (!warehouseId || lines.length === 0) {
      return;
    }
    const requests = lines.map((line) =>
      this.balancesApi
        .listPaged({
          pageNumber: 1,
          pageSize: 1,
          warehousePublicId: warehouseId,
          productPublicId: line.componentProductPublicId,
        })
        .pipe(catchError(() => of({ items: [], pageNumber: 1, pageSize: 1, totalCount: 0, totalPages: 0 }))),
    );
    forkJoin(requests)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((results) => {
        const updated = lines.map((line, index) => {
          const balance = results[index]?.items?.[0];
          const availableQty = balance ? balance.onHandQty - balance.reservedQty : null;
          const requiredQty = line.qty;
          let stockClass: BomPreviewRow['stockClass'] = 'unknown';
          if (availableQty !== null) {
            stockClass = availableQty >= requiredQty ? 'ok' : 'low';
          }
          return { ...line, availableQty, stockClass };
        });
        this.bomLines.set(updated);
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
      return this.i18n.translate('manufacturingProductionOrderWizard.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private resolveBomLoadError(err: unknown): string {
    const key = resolveBomErrorKey(err);
    if (key === 'manufacturingBomErrors.notFound' || key === 'manufacturingBomErrors.notApproved') {
      return this.i18n.translate('manufacturingProductionOrderWizard.bomRequired');
    }
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof HttpErrorResponse) {
      const body = err.error;
      if (body && typeof body === 'object') {
        const message = (body as { message?: string; Message?: string }).message
          ?? (body as { Message?: string }).Message;
        if (typeof message === 'string' && message.trim()) {
          return message.trim();
        }
      }
    }
    if (err instanceof ApiBusinessError && err.message.trim()) {
      return err.message.trim();
    }
    return this.i18n.translate('manufacturingProductionOrderWizard.bomRequired');
  }
}
