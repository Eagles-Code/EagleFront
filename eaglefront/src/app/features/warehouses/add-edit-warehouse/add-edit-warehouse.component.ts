import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { entityNameValidators } from '../../../core/forms/entity-name.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  WarehouseCostingMethod,
  type WarehouseCreatePayload,
  type WarehouseDetailDto,
  type WarehouseCostingMethodValue,
} from '../../../core/models/warehouse.model';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';

@Component({
  selector: 'app-add-edit-warehouse',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-warehouse.component.html',
  styleUrl: './add-edit-warehouse.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditWarehouseComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly branchLookup = inject(BranchLookupService);

  protected readonly WarehouseCostingMethod = WarehouseCostingMethod;
  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly productCount = signal(0);
  protected readonly showLinkProductsModal = signal(false);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  private pendingCreatePayload: WarehouseCreatePayload | null = null;

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', [Validators.required]],
    code: [{ value: '', disabled: true }],
    nameAr: ['', entityNameValidators()],
    nameEn: ['', entityNameValidators()],
    costingMethod: [WarehouseCostingMethod.WeightedAverage as WarehouseCostingMethodValue],
    isDefault: [false],
    isActive: [true],
  });

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'warehouseForm.pageSubtitleCreate' : 'warehouseForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'warehouseForm.breadcrumbCreate' : 'warehouseForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('warehouseForm.noPermission'), 'add-edit-warehouse-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
    if (this.isCreate()) {
      this.loadProductCount();
    }
  }

  protected linkProductsModalMessage(): string {
    return this.i18n.translate('warehouseForm.linkProductsModalMessage', {
      count: this.productCount(),
    });
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('warehouseForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('warehouseForm.activityOn')
      : this.i18n.translate('warehouseForm.activityOff');
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Warehouse.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Core.Warehouse.Create')
      : this.auth.hasPermission('Core.Warehouse.Edit');
  }

  protected hasProductLinkPermission(): boolean {
    return this.auth.hasPermission('Catalog.Product.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Core.Warehouse.Create')
      : this.auth.hasPermission('Core.Warehouse.View');
  }

  protected selectCosting(method: WarehouseCostingMethodValue): void {
    this.form.controls.costingMethod.setValue(method);
    this.form.controls.costingMethod.markAsTouched();
  }

  protected isCostingSelected(method: WarehouseCostingMethodValue): boolean {
    return this.form.controls.costingMethod.value === method;
  }

  private loadProductCount(): void {
    this.productsApi
      .listPaged({ pageNumber: 1, pageSize: 1 })
      .pipe(
        catchError(() =>
          of({ items: [], totalCount: 0, pageNumber: 1, pageSize: 1, totalPages: 0 }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (page) => this.productCount.set(page.totalCount),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
    this.branchLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as BranchLookupItem[])),
        finalize(() => this.catalogLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (list) => {
          this.branches.set(list);
          if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
            this.loadDetail(this.publicId()!);
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.warehousesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: WarehouseDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      branchPublicId: normalizeGuidString(d.branchPublicId) || d.branchPublicId,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      costingMethod: d.costingMethod,
      isDefault: d.isDefault,
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected cancel(): void {
    const pid = this.publicId();
    if (pid && !this.isCreate()) {
      void this.router.navigate(['/app/inventory-warehouses', pid]);
      return;
    }
    void this.router.navigateByUrl('/app/inventory-warehouses');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const branchPublicId = raw.branchPublicId.trim();
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();

    if (this.isCreate()) {
      const payload: WarehouseCreatePayload = {
        branchPublicId,
        nameAr,
        nameEn,
        isDefault: raw.isDefault,
        costingMethod: raw.costingMethod,
      };
      if (this.productCount() > 0) {
        this.pendingCreatePayload = payload;
        this.showLinkProductsModal.set(true);
        return;
      }
      this.executeCreate(payload, false);
      return;
    }

    this.saving.set(true);

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    const code = raw.code.trim();
    if (!code) {
      this.saving.set(false);
      this.error.set(this.i18n.translate('warehouseForm.errorMissingCode'));
      return;
    }
    this.warehousesApi
      .update(pid, {
        code,
        branchPublicId,
        nameAr,
        nameEn,
        isDefault: raw.isDefault,
        costingMethod: raw.costingMethod,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('warehouseForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected closeLinkProductsModal(): void {
    if (this.saving()) {
      return;
    }
    this.showLinkProductsModal.set(false);
    this.pendingCreatePayload = null;
  }

  protected confirmCreateWithoutLinking(): void {
    const payload = this.pendingCreatePayload;
    if (!payload) {
      return;
    }
    this.showLinkProductsModal.set(false);
    this.pendingCreatePayload = null;
    this.executeCreate(payload, false);
  }

  protected confirmCreateWithLinking(): void {
    const payload = this.pendingCreatePayload;
    if (!payload) {
      return;
    }
    this.showLinkProductsModal.set(false);
    this.pendingCreatePayload = null;
    this.executeCreate(payload, true);
  }

  private executeCreate(payload: WarehouseCreatePayload, linkProducts: boolean): void {
    this.saving.set(true);
    this.warehousesApi
      .create(payload)
      .pipe(
        switchMap((newId) => {
          if (!linkProducts || !this.hasProductLinkPermission()) {
            return of({ newId, linkResult: null as { linksCreated: number; totalProducts: number } | null });
          }
          return this.warehousesApi.linkAllProducts(newId).pipe(
            map((linkResult) => ({ newId, linkResult })),
            catchError((err: unknown) => {
              this.error.set(this.resolveError(err));
              return of({ newId, linkResult: null });
            }),
          );
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ newId, linkResult }) => {
          if (linkResult && linkResult.linksCreated > 0) {
            if (linkResult.linksCreated < linkResult.totalProducts) {
              this.success.set(
                this.i18n.translate('warehouseForm.linkProductsPartialSuccess', {
                  linked: linkResult.linksCreated,
                  total: linkResult.totalProducts,
                }),
              );
            } else {
              this.success.set(
                this.i18n.translate('warehouseForm.linkProductsSuccess', {
                  count: linkResult.linksCreated,
                }),
              );
            }
          }
          void this.router.navigate(['/app/inventory-warehouses', newId], { replaceUrl: true });
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      const ve = err.validationErrors;
      if (ve) {
        const msgs = Object.values(ve).flatMap((arr) => arr.map((x) => x.message));
        if (msgs.length) {
          return msgs.join(' ');
        }
      }
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      const fromBody = this.validationMessagesFromBody(err.error);
      if (fromBody) {
        return fromBody;
      }
      if (err.status === 403) {
        return this.i18n.translate('warehouseForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private validationMessagesFromBody(body: unknown): string | null {
    if (!body || typeof body !== 'object') {
      return null;
    }
    const o = body as { validationErrors?: unknown };
    const ve = o.validationErrors;
    if (!ve || typeof ve !== 'object') {
      return null;
    }
    const msgs = Object.values(ve as Record<string, unknown>).flatMap((arr) => {
      if (!Array.isArray(arr)) {
        return [];
      }
      return arr
        .map((x) => (x && typeof x === 'object' && 'message' in x ? String((x as { message: string }).message) : ''))
        .filter(Boolean);
    });
    return msgs.length ? msgs.join(' ') : null;
  }
}
