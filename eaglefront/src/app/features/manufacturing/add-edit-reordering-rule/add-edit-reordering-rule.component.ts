import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { resolveReorderingRuleErrorKey } from '../../../core/manufacturing/reordering-rule-error.util';
import {
  ReorderingActionType,
  ReorderingTriggerMode,
  type ReorderingActionTypeValue,
  type ReorderingRuleDetailDto,
  type ReorderingTriggerModeValue,
} from '../../../core/manufacturing/reordering-rule.model';
import {
  authHasReorderingRuleCreatePermission,
  authHasReorderingRuleEditPermission,
  authHasReorderingRuleViewPermission,
} from '../../../core/manufacturing/reordering-rule-permissions';
import { ReorderingRulesService } from '../../../core/manufacturing/reordering-rules.service';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';

function qtyRangeValidator(control: AbstractControl): ValidationErrors | null {
  const min = Number(control.get('minQty')?.value);
  const max = Number(control.get('maxQty')?.value);
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return null;
  }
  if (max <= min) {
    return { maxGreaterThanMin: true };
  }
  return null;
}

@Component({
  selector: 'app-add-edit-reordering-rule',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-reordering-rule.component.html',
  styleUrl: './add-edit-reordering-rule.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditReorderingRuleComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly rulesApi = inject(ReorderingRulesService);
  private readonly productsApi = inject(ProductsService);
  private readonly warehousesApi = inject(WarehousesService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly ReorderingActionType = ReorderingActionType;
  protected readonly ReorderingTriggerMode = ReorderingTriggerMode;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);

  protected readonly form = this.fb.nonNullable.group(
    {
      productPublicId: ['', [Validators.required]],
      warehousePublicId: ['', [Validators.required]],
      minQty: [0, [Validators.required, Validators.min(0)]],
      maxQty: [0, [Validators.required, Validators.min(0.0001)]],
      actionType: [ReorderingActionType.CreatePurchaseRequest as ReorderingActionTypeValue, [Validators.required]],
      triggerMode: [ReorderingTriggerMode.Automatic as ReorderingTriggerModeValue, [Validators.required]],
      isActive: [true],
    },
    { validators: [qtyRangeValidator] },
  );

  protected readonly pageTitleKey = computed(() =>
    this.isCreate()
      ? 'manufacturingReorderingRuleForm.pageTitleCreate'
      : 'manufacturingReorderingRuleForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate()
      ? 'manufacturingReorderingRuleForm.pageSubtitleCreate'
      : 'manufacturingReorderingRuleForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate()
      ? 'manufacturingReorderingRuleForm.breadcrumbCreate'
      : 'manufacturingReorderingRuleForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingReorderingRuleForm.noPermission'), 'add-edit-reordering-rule-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
    } else {
      this.form.controls.productPublicId.disable({ emitEvent: false });
      this.form.controls.warehousePublicId.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('manufacturingReorderingRuleForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('manufacturingReorderingRuleForm.activityOn')
      : this.i18n.translate('manufacturingReorderingRuleForm.activityOff');
  }

  protected displayProductLookup(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${p.code} — ${name}` : name;
  }

  protected displayWarehouseLookup(w: WarehouseLookupItem): string {
    return this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
  }

  protected hasViewPermission(): boolean {
    return authHasReorderingRuleViewPermission(this.auth);
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasReorderingRuleCreatePermission(this.auth)
      : authHasReorderingRuleEditPermission(this.auth);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasReorderingRuleCreatePermission(this.auth)
      : authHasReorderingRuleViewPermission(this.auth);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/manufacturing/reordering-rules');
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
    const minQty = Number(raw.minQty);
    const maxQty = Number(raw.maxQty);

    this.saving.set(true);
    if (this.isCreate()) {
      const productPublicId = normalizeGuidString(raw.productPublicId);
      const warehousePublicId = normalizeGuidString(raw.warehousePublicId);
      if (!productPublicId) {
        this.saving.set(false);
        this.error.set(this.i18n.translate('manufacturingReorderingRuleForm.validation.productRequired'));
        return;
      }
      if (!warehousePublicId) {
        this.saving.set(false);
        this.error.set(this.i18n.translate('manufacturingReorderingRuleForm.validation.warehouseRequired'));
        return;
      }
      this.rulesApi
        .create({
          productPublicId,
          warehousePublicId,
          minQty,
          maxQty,
          triggerMode: raw.triggerMode,
          actionType: raw.actionType,
          isActive: true,
        })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            void this.router.navigateByUrl('/app/manufacturing/reordering-rules');
          },
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.rulesApi
      .update(pid, {
        publicId: pid,
        minQty,
        maxQty,
        triggerMode: raw.triggerMode,
        actionType: raw.actionType,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('manufacturingReorderingRuleForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
    this.productsApi
      .lookup({ includeInactive: false })
      .pipe(
        catchError(() => of([] as ProductLookupItem[])),
        finalize(() => this.catalogLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (products) => {
          this.products.set(products);
          this.warehousesApi
            .lookup({ includeInactive: false })
            .pipe(catchError(() => of([] as WarehouseLookupItem[])), takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (warehouses) => {
                this.warehouses.set(warehouses);
                if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
                  this.loadDetail(this.publicId()!);
                }
              },
            });
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.rulesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: ReorderingRuleDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      productPublicId: d.productPublicId,
      warehousePublicId: d.warehousePublicId,
      minQty: d.minQty,
      maxQty: d.maxQty,
      actionType: d.actionType,
      triggerMode: d.triggerMode,
      isActive: d.isActive,
    });
    this.form.controls.productPublicId.disable({ emitEvent: false });
    this.form.controls.warehousePublicId.disable({ emitEvent: false });
  }

  private resolveError(err: unknown): string {
    const key = resolveReorderingRuleErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('manufacturingReorderingRuleForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
