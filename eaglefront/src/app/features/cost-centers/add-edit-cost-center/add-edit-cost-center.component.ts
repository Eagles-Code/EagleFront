import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CostCenterDetailDto, CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { collectDescendantIds, costCenterLookupLabel } from '../cost-center-tree.util';

@Component({
  selector: 'app-add-edit-cost-center',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-cost-center.component.html',
  styleUrl: './add-edit-cost-center.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditCostCenterComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly costApi = inject(CostCentersService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly catalogLoading = signal(true);
  protected readonly saving = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly parentLookup = signal<CostCenterLookupDto[]>([]);
  protected readonly allItems = signal<CostCenterDetailDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    parentCostCenterPublicId: [''],
    annualBudget: [null as number | null, [Validators.min(0)]],
  });

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'costCenterForm.breadcrumbCreate' : 'costCenterForm.breadcrumbEdit',
  );

  protected readonly formReady = computed(() => this.form.valid && !this.saving());

  protected readonly parentOptions = computed(() => {
    const lang = this.lang();
    const editingId = this.publicId();
    const blocked = editingId ? collectDescendantIds(editingId, this.allItems()) : new Set<string>();
    return this.parentLookup()
      .filter((p) => !editingId || !blocked.has(p.publicId))
      .map((p) => ({
        value: p.publicId,
        label: costCenterLookupLabel(p, lang),
      }));
  });

  protected readonly previewParentLabel = computed(() => {
    const parentId = this.form.controls.parentCostCenterPublicId.value?.trim();
    if (!parentId) {
      return this.i18n.translate('costCenterForm.previewRoot');
    }
    const parent = this.parentLookup().find((p) => p.publicId === parentId);
    return parent ? costCenterLookupLabel(parent, this.lang()) : '—';
  });

  protected readonly previewNewLabel = computed(() => {
    const ar = this.form.controls.nameAr.value.trim();
    const en = this.form.controls.nameEn.value.trim();
    if (this.lang() === 'ar') {
      return ar || en || this.i18n.translate('costCenterForm.previewNewPlaceholder');
    }
    return en || ar || this.i18n.translate('costCenterForm.previewNewPlaceholder');
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('costCenterForm.noPermission'), 'add-edit-cost-center-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.CostCenter.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Accounting.CostCenter.Create')
      : this.auth.hasPermission('Accounting.CostCenter.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Accounting.CostCenter.Create')
      : this.auth.hasPermission('Accounting.CostCenter.View');
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
    this.costApi
      .lookup(true)
      .pipe(
        catchError(() => of([] as CostCenterLookupDto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (lookup) => {
          this.parentLookup.set(lookup);
          this.costApi
            .listPaged({
              pageNumber: 1,
              pageSize: 500,
              sortBy: 'code',
              includeInactive: true,
            })
            .pipe(finalize(() => this.catalogLoading.set(false)))
            .subscribe({
              next: (page) => this.allItems.set(page.items ?? []),
              error: () => this.allItems.set([]),
            });
        },
        error: () => this.catalogLoading.set(false),
      });

    const pid = this.publicId();
    if (!this.isCreate() && pid && this.hasViewPermission()) {
      this.loadDetail(pid);
    }
  }

  private loadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.costApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: CostCenterDetailDto): void {
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      parentCostCenterPublicId: d.parentCostCenterPublicId ?? '',
      annualBudget: d.annualBudget ?? null,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/cost-centers');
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
    const payload = {
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      parentCostCenterPublicId: raw.parentCostCenterPublicId?.trim() || null,
      annualBudget: raw.annualBudget ?? null,
    };
    this.saving.set(true);
    const donePipe = finalize(() => this.saving.set(false));
    const onDone = {
      next: () => void this.router.navigateByUrl('/app/cost-centers'),
      error: (err: unknown) => this.error.set(this.resolveError(err)),
    };
    if (this.isCreate()) {
      this.costApi
        .create(payload)
        .pipe(donePipe, takeUntilDestroyed(this.destroyRef))
        .subscribe(onDone);
    } else {
      this.costApi
        .update(this.publicId()!, payload)
        .pipe(donePipe, takeUntilDestroyed(this.destroyRef))
        .subscribe(onDone);
    }
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('costCenterForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
