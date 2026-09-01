import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import {catchError, finalize, switchMap, startWith } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  BomCloneState,
  BomCostSimulatorResultDto,
  BomCreatePayload,
  BomDetailDto,
  BomListItemDto,
  BomUpdatePayload,
  ExplodedBomLineDto,
} from '../../../core/manufacturing/bom.model';
import { BomStatus, BomType, type BomTypeValue } from '../../../core/manufacturing/bom.model';
import { resolveBomErrorKey } from '../../../core/manufacturing/bom-error.util';
import {
  authHasBomApprovePermission,
  authHasBomCreatePermission,
  authHasBomDeletePermission,
  authHasBomEditPermission,
  authHasBomViewPermission,
} from '../../../core/manufacturing/bom-permissions';
import { BomsService } from '../../../core/manufacturing/boms.service';
import type { ProductLookupItem, ProductVariantDetailDto } from '../../../core/models/product.model';
import type { UnitLookupItem } from '../../../core/models/unit.model';
import type { WorkCenterListItemDto } from '../../../core/manufacturing/work-center.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { ProductsService } from '../../../core/products/products.service';
import { UnitsService } from '../../../core/units/units.service';
import {
  createDraftRoutingOperation,
  draftOperationsToPayload,
  mapDetailOperationsToDraft,
  validateDraftRoutingOperation,
  type DraftRoutingOperation,
} from '../../../core/manufacturing/bom-routing-operation.util';
import { WorkCentersService } from '../../../core/manufacturing/work-centers.service';

type BomTab = 'components' | 'tree' | 'operations';

interface DraftLine {
  id: string;
  componentProductPublicId: string;
  componentProductCode: string;
  componentProductNameAr: string;
  componentProductNameEn: string;
  componentVariantPublicId: string | null;
  qty: number;
  unitPublicId: string;
  scrapPercentage: number;
  isByProduct: boolean;
  costSharePercentage: number;
  sortOrder: number;
}


interface TreeRow {
  level: number;
  label: string;
  qty: number;
  isByProduct: boolean;
}

let localIdCounter = 0;
function newLocalId(): string {
  localIdCounter += 1;
  return `local-${localIdCounter}`;
}

@Component({
  selector: 'app-add-edit-bom',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent, DecimalPipe,
    AppDateInputComponent,
  ],
  templateUrl: './add-edit-bom.component.html',
  styleUrl: './add-edit-bom.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditBomComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly auth = inject(AuthService);
  private readonly bomsApi = inject(BomsService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly workCentersApi = inject(WorkCentersService);

  protected readonly BomStatus = BomStatus;
  protected readonly BomType = BomType;
  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly sidebarLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly actionBusy = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly isEditMode = signal(false);
  protected readonly publicId = signal<string | null>(null);
  protected readonly detail = signal<BomDetailDto | null>(null);

  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly workCenters = signal<WorkCenterListItemDto[]>([]);
  protected readonly productVariants = signal<ProductVariantDetailDto[]>([]);
  protected readonly lineVariantCache = signal<Record<string, ProductVariantDetailDto[]>>({});

  protected readonly lines = signal<DraftLine[]>([]);
  protected readonly operations = signal<DraftRoutingOperation[]>([]);
  protected readonly activeTab = signal<BomTab>('components');

  protected readonly explodedLines = signal<ExplodedBomLineDto[]>([]);
  protected readonly costSummary = signal<BomCostSimulatorResultDto | null>(null);
  protected readonly versionHistory = signal<BomListItemDto[]>([]);

  protected readonly lineDraftProductId = signal('');
  protected readonly lineDraftVariantId = signal('');
  protected readonly lineDraftQty = signal(1);
  protected readonly lineDraftUnitId = signal('');
  protected readonly lineDraftScrap = signal(0);
  protected readonly lineDraftByProduct = signal(false);
  protected readonly lineDraftCostShare = signal(0);
  protected readonly lineDraftVariants = signal<ProductVariantDetailDto[]>([]);

  protected readonly opDraftSequence = signal(10);
  protected readonly opDraftWorkCenterId = signal('');
  protected readonly opDraftNameAr = signal('');
  protected readonly opDraftNameEn = signal('');
  protected readonly opDraftSetup = signal(0);
  protected readonly opDraftRun = signal(0);

  protected readonly form = this.fb.nonNullable.group({
    productPublicId: ['', [Validators.required]],
    productVariantPublicId: [''],
    bomType: [BomType.Production as BomTypeValue, [Validators.required]],
    yieldQty: [1, [Validators.required, Validators.min(0.0001)]],
    yieldUnitPublicId: ['', [Validators.required]],
    effectiveFrom: [''],
    effectiveTo: [''],
    isActive: [true],
  });

  protected readonly effectiveFromValue = toSignal(
    this.form.controls.effectiveFrom.valueChanges.pipe(startWith(this.form.controls.effectiveFrom.value)),
    { initialValue: this.form.controls.effectiveFrom.value },
  );

  protected readonly isReadOnly = computed(() => {
    const d = this.detail();
    if (this.isCreate()) {
      return false;
    }
    if (this.isEditMode()) {
      return d ? d.status !== BomStatus.Draft : false;
    }
    return true;
  });

  protected readonly canEditFields = computed(() => {
    if (this.isReadOnly()) {
      return false;
    }
    return this.isCreate() || this.isEditMode();
  });

  protected readonly statusLabelKey = computed(() => {
    const s = this.detail()?.status;
    if (s === BomStatus.Approved) {
      return 'manufacturingBomManagement.statusApproved';
    }
    if (s === BomStatus.Obsolete) {
      return 'manufacturingBomManagement.statusObsolete';
    }
    if (s === BomStatus.Draft) {
      return 'manufacturingBomManagement.statusDraft';
    }
    return 'manufacturingBomManagement.statusDraft';
  });

  protected readonly hierarchyRows = computed((): TreeRow[] => {
    const exploded = this.explodedLines();
    if (exploded.length > 0) {
      return exploded.map((row) => ({
        level: row.level,
        label: this.i18n.lang() === 'en' ? row.componentProductNameEn : row.componentProductNameAr,
        qty: row.qty,
        isByProduct: row.isByProduct,
      }));
    }
    return this.lines().map((line) => ({
      level: 0,
      label: this.i18n.lang() === 'en' ? line.componentProductNameEn : line.componentProductNameAr,
      qty: line.qty,
      isByProduct: line.isByProduct,
    }));
  });

  protected readonly treeTabRows = computed((): TreeRow[] => {
    const d = this.detail();
    if (d && d.status === BomStatus.Approved && this.explodedLines().length > 0) {
      return this.hierarchyRows();
    }
    if (d && d.status !== BomStatus.Approved) {
      return [];
    }
    return this.hierarchyRows();
  });

  protected readonly pageTitleKey = computed(() => {
    if (this.isCreate()) {
      return 'manufacturingBomForm.pageTitleCreate';
    }
    if (this.isEditMode()) {
      return 'manufacturingBomForm.pageTitleEdit';
    }
    return 'manufacturingBomForm.pageTitleView';
  });

  protected readonly pageSubtitleKey = computed(() => {
    if (this.isCreate()) {
      return 'manufacturingBomForm.pageSubtitleCreate';
    }
    if (this.isEditMode()) {
      return 'manufacturingBomForm.pageSubtitleEdit';
    }
    return 'manufacturingBomForm.pageSubtitleView';
  });

  protected readonly breadcrumbKey = computed(() => {
    if (this.isCreate()) {
      return 'manufacturingBomForm.breadcrumbCreate';
    }
    if (this.isEditMode()) {
      return 'manufacturingBomForm.breadcrumbEdit';
    }
    return 'manufacturingBomForm.breadcrumbView';
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingBomForm.noPermission'), 'add-edit-bom-perm-0');
      }
    });

    afterNextRender(() => this.bootstrap());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('publicId');
      const url = this.router.url;
      const isNew = url.includes('/boms/new');
      const isEdit = url.includes('/edit');
      this.isCreate.set(isNew);
      this.isEditMode.set(!isNew && isEdit);
      this.publicId.set(id && !isNew ? id : null);
      if (!isNew && id) {
        this.loadDetail(id);
      }
    });
  }

  protected canAccessPage(): boolean {
    if (this.isCreate()) {
      return authHasBomCreatePermission(this.auth) || authHasBomViewPermission(this.auth);
    }
    if (this.isEditMode()) {
      return authHasBomEditPermission(this.auth);
    }
    return authHasBomViewPermission(this.auth);
  }

  protected hasSavePermission(): boolean {
    if (this.isCreate()) {
      return authHasBomCreatePermission(this.auth);
    }
    return authHasBomEditPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasBomEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasBomApprovePermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasBomDeletePermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasBomCreatePermission(this.auth);
  }

  protected displayProductName(productId: string): string {
    const p = this.products().find((x) => x.publicId === productId);
    if (!p) {
      return productId;
    }
    return this.displayProductLookup(p);
  }

  protected displayProductLookup(p: ProductLookupItem): string {
    return this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
  }

  protected displayLineProduct(line: DraftLine): string {
    return this.i18n.lang() === 'en' ? line.componentProductNameEn : line.componentProductNameAr;
  }

  protected displayUnit(unitId: string): string {
    const u = this.units().find((x) => normalizeGuidString(x.publicId) === normalizeGuidString(unitId));
    if (!u) {
      return unitId;
    }
    return this.i18n.lang() === 'en' ? u.nameEn : u.nameAr;
  }

  protected variantsForLine(line: DraftLine): ProductVariantDetailDto[] {
    return this.lineVariantCache()[line.componentProductPublicId] ?? [];
  }

  protected setTab(tab: BomTab): void {
    this.activeTab.set(tab);
  }

  protected onProductChange(productId: string): void {
    this.form.patchValue({ productPublicId: productId, productVariantPublicId: '' });
    this.loadProductVariants(productId, (variants) => this.productVariants.set(variants));
    const product = this.products().find((p) => p.publicId === productId);
    if (product) {
      void this.productsApi.getByPublicId(productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (detail) => {
          const unitId = normalizeGuidString(detail.baseUnitPublicId);
          if (unitId && !this.form.controls.yieldUnitPublicId.value) {
            this.form.patchValue({ yieldUnitPublicId: unitId });
          }
        },
      });
    }
  }

  protected onLineDraftProductChange(productId: string): void {
    this.lineDraftProductId.set(productId);
    this.lineDraftVariantId.set('');
    const product = this.products().find((p) => p.publicId === productId);
    if (product) {
      void this.productsApi.getByPublicId(productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (detail) => {
          const unitId = normalizeGuidString(detail.baseUnitPublicId);
          if (unitId) {
            this.lineDraftUnitId.set(unitId);
          }
        },
      });
    }
    this.loadProductVariants(productId, (variants) => {
      this.lineDraftVariants.set(variants);
      this.lineVariantCache.update((cache) => ({ ...cache, [productId]: variants }));
    });
  }

  protected addLine(): void {
    if (!this.canEditFields()) {
      return;
    }
    const productId = this.lineDraftProductId().trim();
    const unitId = normalizeGuidString(this.lineDraftUnitId());
    const qty = Number(this.lineDraftQty());
    if (!productId) {
      this.error.set(this.i18n.translate('manufacturingBomForm.validation.componentRequired'));
      return;
    }
    if (!unitId) {
      this.error.set(this.i18n.translate('manufacturingBomForm.validation.unitRequired'));
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      this.error.set(this.i18n.translate('manufacturingBomForm.validation.qtyMin'));
      return;
    }
    const product = this.products().find((p) => p.publicId === productId);
    const sortOrder = this.lines().length + 1;
    const line: DraftLine = {
      id: newLocalId(),
      componentProductPublicId: productId,
      componentProductCode: product?.code ?? '',
      componentProductNameAr: product?.nameAr ?? '',
      componentProductNameEn: product?.nameEn ?? '',
      componentVariantPublicId: this.lineDraftVariantId().trim() || null,
      qty,
      unitPublicId: unitId,
      scrapPercentage: Number(this.lineDraftScrap()) || 0,
      isByProduct: this.lineDraftByProduct(),
      costSharePercentage: this.lineDraftByProduct() ? Number(this.lineDraftCostShare()) || 0 : 0,
      sortOrder,
    };
    this.lines.update((rows) => [...rows, line]);
    this.lineDraftProductId.set('');
    this.lineDraftVariantId.set('');
    this.lineDraftQty.set(1);
    this.lineDraftScrap.set(0);
    this.lineDraftByProduct.set(false);
    this.lineDraftCostShare.set(0);
    this.lineDraftVariants.set([]);
  }

  protected removeLine(line: DraftLine): void {
    if (!this.canEditFields()) {
      return;
    }
    this.lines.update((rows) => rows.filter((l) => l.id !== line.id).map((l, i) => ({ ...l, sortOrder: i + 1 })));
  }

  protected updateLineField(line: DraftLine, field: keyof DraftLine, value: unknown): void {
    if (!this.canEditFields()) {
      return;
    }
    this.lines.update((rows) =>
      rows.map((l) => {
        if (l.id !== line.id) {
          return l;
        }
        const updated = { ...l, [field]: value } as DraftLine;
        if (field === 'isByProduct' && !value) {
          updated.costSharePercentage = 0;
        }
        return updated;
      }),
    );
  }

  protected onLineProductChange(line: DraftLine, productId: string): void {
    const product = this.products().find((p) => p.publicId === productId);
    this.lines.update((rows) =>
      rows.map((l) => {
        if (l.id !== line.id) {
          return l;
        }
        return {
          ...l,
          componentProductPublicId: productId,
          componentProductCode: product?.code ?? '',
          componentProductNameAr: product?.nameAr ?? '',
          componentProductNameEn: product?.nameEn ?? '',
          componentVariantPublicId: null,
        };
      }),
    );
    this.loadProductVariants(productId, (variants) => {
      this.lineVariantCache.update((cache) => ({ ...cache, [productId]: variants }));
    });
  }

  protected addOperation(): void {
    if (!this.canEditFields()) {
      return;
    }
    const validationKey = validateDraftRoutingOperation({
      workCenterPublicId: this.opDraftWorkCenterId(),
      nameAr: this.opDraftNameAr(),
      nameEn: this.opDraftNameEn(),
    });
    if (validationKey) {
      this.error.set(this.i18n.translate(validationKey));
      return;
    }
    const op = createDraftRoutingOperation({
      sequenceNo: Number(this.opDraftSequence()) || 10,
      workCenterPublicId: this.opDraftWorkCenterId(),
      nameAr: this.opDraftNameAr(),
      nameEn: this.opDraftNameEn(),
      setupTimeMinutes: this.opDraftSetup(),
      runTimeMinutesPerUnit: this.opDraftRun(),
    });
    this.operations.update((rows) => [...rows, op]);
    this.opDraftSequence.set(op.sequenceNo + 10);
    this.opDraftWorkCenterId.set('');
    this.opDraftNameAr.set('');
    this.opDraftNameEn.set('');
    this.opDraftSetup.set(0);
    this.opDraftRun.set(0);
  }

  protected removeOperation(op: DraftRoutingOperation): void {
    if (!this.canEditFields()) {
      return;
    }
    this.operations.update((rows) => rows.filter((o) => o.id !== op.id));
  }

  protected updateOperationField(op: DraftRoutingOperation, field: keyof DraftRoutingOperation, value: unknown): void {
    if (!this.canEditFields()) {
      return;
    }
    this.operations.update((rows) =>
      rows.map((o) => (o.id === op.id ? ({ ...o, [field]: value } as DraftRoutingOperation) : o)),
    );
  }

  protected save(): void {
    if (!this.hasSavePermission() || !this.canEditFields()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form);
      this.showFieldErrors.set(true);
      return;
    }
    if (this.lines().length === 0) {
      this.error.set(this.i18n.translate('manufacturingBomForm.validation.needsLines'));
      return;
    }

    this.saving.set(true);
    const payload = this.buildPayload();

    const req$ = this.isCreate()
      ? this.bomsApi.create(payload.create!).pipe(
          switchMap((id) => {
            this.success.set(this.i18n.translate('manufacturingBomForm.saveSuccess'));
            void this.router.navigate(['/app/manufacturing/boms', id]);
            return of(null);
          }),
        )
      : this.bomsApi.update(this.publicId()!, payload.update!).pipe(
          switchMap(() => {
            this.success.set(this.i18n.translate('manufacturingBomForm.saveSuccess'));
            const id = this.publicId();
            if (id) {
              this.loadDetail(id);
            }
            return of(null);
          }),
        );

    req$.pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      error: (err: unknown) => this.error.set(this.resolveError(err)),
    });
  }

  protected discard(): void {
    void this.router.navigate(['/app/manufacturing/boms']);
  }

  protected navigateNew(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/manufacturing/boms/new');
  }

  protected cloneAsNewVersion(): void {
    const d = this.detail();
    if (!d || !this.hasCreatePermission()) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/boms/new'], {
      state: { sourcePublicId: d.publicId } satisfies BomCloneState,
    });
  }

  protected confirmApprove(): void {
    const id = this.publicId();
    if (!id || !this.hasApprovePermission() || this.detail()?.status !== BomStatus.Draft) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('manufacturingBomForm.confirmApprove'))) {
      return;
    }
    this.actionBusy.set(true);
    this.bomsApi
      .approve(id)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('manufacturingBomForm.approveSuccess'));
          this.loadDetail(id);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected confirmObsolete(): void {
    const id = this.publicId();
    if (!id || !this.hasApprovePermission() || this.detail()?.status !== BomStatus.Approved) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('manufacturingBomForm.confirmObsolete'))) {
      return;
    }
    this.actionBusy.set(true);
    this.bomsApi
      .obsolete(id)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('manufacturingBomForm.obsoleteSuccess'));
          this.loadDetail(id);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected confirmDelete(): void {
    const id = this.publicId();
    if (!id || !this.hasDeletePermission() || this.detail()?.status !== BomStatus.Draft) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('manufacturingBomForm.confirmDelete'))) {
      return;
    }
    this.actionBusy.set(true);
    this.bomsApi
      .delete(id)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('manufacturingBomForm.deleteSuccess'));
          void this.router.navigate(['/app/manufacturing/boms']);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected openVersion(row: BomListItemDto): void {
    void this.router.navigate(['/app/manufacturing/boms', row.publicId]);
  }

  protected openEdit(): void {
    const id = this.publicId();
    if (!id || !this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/boms', id, 'edit']);
  }

  protected openRouting(): void {
    const id = this.publicId();
    if (!id) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/boms', id, 'routing']);
  }

  protected statusLabelKeyFor(status: number): string {
    if (status === BomStatus.Approved) {
      return 'manufacturingBomManagement.statusApproved';
    }
    if (status === BomStatus.Obsolete) {
      return 'manufacturingBomManagement.statusObsolete';
    }
    return 'manufacturingBomManagement.statusDraft';
  }

  protected formatMoney(value: number): string {
    return this.currencyFormat.format(value);
  }

  private bootstrap(): void {
    if (!this.canAccessPage()) {
      this.catalogLoading.set(false);
      return;
    }
    this.catalogLoading.set(true);
    forkJoin({
      products: this.productsApi.lookup().pipe(catchError(() => of([] as ProductLookupItem[]))),
      units: this.unitsApi.lookup().pipe(catchError(() => of([] as UnitLookupItem[]))),
      workCenters: this.workCentersApi
        .listPaged({ pageNumber: 1, pageSize: 200, isActive: true })
        .pipe(catchError(() => of({ items: [] as WorkCenterListItemDto[] }))),
    })
      .pipe(finalize(() => this.catalogLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ products, units, workCenters }) => {
        this.products.set(products);
        this.units.set(units);
        this.workCenters.set(workCenters.items ?? []);
        if (this.isCreate()) {
          this.applyCloneFromState();
        }
      });
  }

  private applyCloneFromState(): void {
    const state = (history.state ?? {}) as BomCloneState & { sourcePublicId?: string };
    const sourceId = state?.sourcePublicId;
    if (!sourceId) {
      return;
    }
    this.bomsApi
      .getByPublicId(sourceId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.applyDetailToForm(detail, true),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(id: string): void {
    this.detailLoading.set(true);
    this.bomsApi
      .getByPublicId(id)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          if (this.isEditMode() || !this.isCreate()) {
            this.applyDetailToForm(detail, false);
          }
          this.loadSidebarData(detail);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private applyDetailToForm(detail: BomDetailDto, forClone: boolean): void {
    this.form.patchValue({
      productPublicId: detail.productPublicId,
      productVariantPublicId: detail.productVariantPublicId ?? '',
      bomType: detail.bomType,
      yieldQty: detail.yieldQty,
      yieldUnitPublicId: detail.yieldUnitPublicId,
      effectiveFrom: detail.effectiveFrom ?? '',
      effectiveTo: detail.effectiveTo ?? '',
      isActive: detail.isActive,
    });
    if (forClone) {
      this.detail.set(null);
      this.publicId.set(null);
    } else {
      this.form.controls.productPublicId.disable();
      this.form.controls.productVariantPublicId.disable();
      this.form.controls.bomType.disable();
    }
    this.lines.set(
      detail.lines.map((line, index) => ({
        id: newLocalId(),
        componentProductPublicId: line.componentProductPublicId,
        componentProductCode: line.componentProductCode,
        componentProductNameAr: line.componentProductNameAr,
        componentProductNameEn: line.componentProductNameEn,
        componentVariantPublicId: line.componentVariantPublicId,
        qty: line.qty,
        unitPublicId: line.unitPublicId,
        scrapPercentage: line.scrapPercentage,
        isByProduct: line.isByProduct,
        costSharePercentage: line.costSharePercentage,
        sortOrder: line.sortOrder || index + 1,
      })),
    );
    this.operations.set(mapDetailOperationsToDraft(detail.operations));
    for (const line of detail.lines) {
      this.loadProductVariants(line.componentProductPublicId, (variants) => {
        this.lineVariantCache.update((cache) => ({
          ...cache,
          [line.componentProductPublicId]: variants,
        }));
      });
    }
    if (detail.productPublicId) {
      this.loadProductVariants(detail.productPublicId, (variants) => this.productVariants.set(variants));
    }
  }

  private loadSidebarData(detail: BomDetailDto): void {
    this.sidebarLoading.set(true);
    const requests: {
      versions: ReturnType<BomsService['listPaged']>;
      explode?: ReturnType<BomsService['explodePreview']>;
      cost?: ReturnType<BomsService['getCostSimulator']>;
    } = {
      versions: this.bomsApi.listPaged({
        pageNumber: 1,
        pageSize: 50,
        productPublicId: detail.productPublicId,
      }),
    };
    if (detail.status === BomStatus.Approved) {
      requests.explode = this.bomsApi.explodePreview(detail.publicId, detail.yieldQty);
      requests.cost = this.bomsApi.getCostSimulator(detail.publicId, detail.yieldQty);
    }
    forkJoin({
      versions: requests.versions.pipe(catchError(() => of({ items: [] as BomListItemDto[] }))),
      explode: (requests.explode ?? of([] as ExplodedBomLineDto[])).pipe(catchError(() => of([] as ExplodedBomLineDto[]))),
      cost: (requests.cost ?? of(null as BomCostSimulatorResultDto | null)).pipe(
        catchError(() => of(null as BomCostSimulatorResultDto | null)),
      ),
    })
      .pipe(finalize(() => this.sidebarLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ versions, explode, cost }) => {
        this.versionHistory.set(
          (versions.items ?? []).filter((v) => v.publicId !== detail.publicId).sort((a, b) => b.version - a.version),
        );
        this.explodedLines.set(explode);
        this.costSummary.set(cost);
      });
  }

  private loadProductVariants(productId: string, onDone: (variants: ProductVariantDetailDto[]) => void): void {
    if (!productId) {
      onDone([]);
      return;
    }
    this.productsApi
      .listVariants(productId, { pageNumber: 1, pageSize: 100 })
      .pipe(catchError(() => of({ items: [] as ProductVariantDetailDto[] })), takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => onDone(result.items ?? []));
  }

  private buildPayload(): { create?: BomCreatePayload; update?: BomUpdatePayload } {
    const raw = this.form.getRawValue();
    const lines = this.lines().map((l) => ({
      componentProductPublicId: l.componentProductPublicId,
      componentVariantPublicId: l.componentVariantPublicId,
      qty: l.qty,
      unitPublicId: l.unitPublicId,
      scrapPercentage: l.scrapPercentage,
      isByProduct: l.isByProduct,
      costSharePercentage: l.isByProduct ? l.costSharePercentage : 0,
      sortOrder: l.sortOrder,
    }));
    const operations = draftOperationsToPayload(this.operations());
    const dates = {
      effectiveFrom: raw.effectiveFrom?.trim() || null,
      effectiveTo: raw.effectiveTo?.trim() || null,
    };
    if (this.isCreate()) {
      return {
        create: {
          productPublicId: raw.productPublicId,
          productVariantPublicId: raw.productVariantPublicId?.trim() || null,
          bomType: raw.bomType as typeof BomType.Production,
          yieldQty: raw.yieldQty,
          yieldUnitPublicId: raw.yieldUnitPublicId,
          ...dates,
          isActive: raw.isActive,
          lines,
          operations,
        },
      };
    }
    return {
      update: {
        yieldQty: raw.yieldQty,
        yieldUnitPublicId: raw.yieldUnitPublicId,
        ...dates,
        isActive: raw.isActive,
        lines,
        operations,
      },
    };
  }

  private resolveError(err: unknown): string {
    const key = resolveBomErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('manufacturingBomForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
