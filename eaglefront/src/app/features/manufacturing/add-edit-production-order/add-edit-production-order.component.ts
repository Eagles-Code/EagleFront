import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, startWith } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProductionOrderDetailDto } from '../../../core/manufacturing/production-order.model';
import { resolveProductionOrderErrorKey } from '../../../core/manufacturing/production-order-error.util';
import {
  authHasProductionOrderEditPermission,
  authHasProductionOrderViewPermission,
} from '../../../core/manufacturing/production-order-permissions';
import { ProductionOrdersService } from '../../../core/manufacturing/production-orders.service';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import {
  canEditProductionOrder,
  formatProductionOrderDate,
  productionOrderStatusBadgeClass,
  productionOrderStatusLabelKey,
} from '../production-order.util';

@Component({
  selector: 'app-add-edit-production-order',
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink, DecimalPipe, FormFieldFooterComponent,
    AppDateInputComponent,
  ],
  templateUrl: './add-edit-production-order.component.html',
  styleUrl: './add-edit-production-order.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditProductionOrderComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProductionOrdersService);
  private readonly costCentersApi = inject(CostCentersService);

  protected readonly showFieldErrors = signal(false);
  protected readonly statusLabelKey = productionOrderStatusLabelKey;
  protected readonly statusBadgeClass = productionOrderStatusBadgeClass;
  protected readonly formatDate = formatProductionOrderDate;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<ProductionOrderDetailDto | null>(null);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly rowVersion = signal<string | null>(null);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly form = this.fb.nonNullable.group({
    plannedQty: [1, [Validators.required, Validators.min(0.0001)]],
    plannedStartDate: [''],
    plannedEndDate: [''],
    costCenterPublicId: [''],
  });

  protected readonly plannedStartDateValue = toSignal(
    this.form.controls.plannedStartDate.valueChanges.pipe(startWith(this.form.controls.plannedStartDate.value)),
    { initialValue: this.form.controls.plannedStartDate.value },
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingProductionOrderForm.noPermission'), 'add-edit-production-order-perm-0');
      }
      if (!this.canEdit()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingProductionOrderForm.notEditable'), 'add-edit-production-order-perm-1');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasProductionOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasProductionOrderEditPermission(this.auth);
  }

  protected canEdit(): boolean {
    const d = this.detail();
    return !!d && canEditProductionOrder(d.status) && this.hasEditPermission();
  }

  protected costCenterLabel(c: CostCenterLookupDto): string {
    return this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
  }

  protected cancel(): void {
    void this.router.navigate(['/app/manufacturing/production-orders', this.publicId()]);
  }

  protected save(): void {
    if (!this.canEdit()) {
      return;
    }
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      revealFormValidationErrors(this.form);
      return;
    }
    const id = this.publicId();
    if (!id) {
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.api
      .update(id, {
        plannedQty: Number(v.plannedQty),
        plannedStartDate: v.plannedStartDate.trim() || null,
        plannedEndDate: v.plannedEndDate.trim() || null,
        costCenterPublicId: v.costCenterPublicId.trim() || null,
        rowVersion: this.rowVersion(),
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('manufacturingProductionOrderForm.saveSuccess'));
          void this.router.navigate(['/app/manufacturing/production-orders', id]);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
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
          this.rowVersion.set(d.rowVersion ?? null);
          this.form.patchValue({
            plannedQty: d.plannedQty,
            plannedStartDate: d.plannedStartDate ?? '',
            plannedEndDate: d.plannedEndDate ?? '',
            costCenterPublicId: d.costCenterPublicId ?? '',
          });
          if (!this.canEdit()) {
            this.form.disable();
          }
          this.loadCostCenters();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadCostCenters(): void {
    this.costCentersApi
      .lookup()
      .pipe(catchError(() => of([] as CostCenterLookupDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.costCenters.set(list));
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
      return this.i18n.translate('manufacturingProductionOrderForm.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
