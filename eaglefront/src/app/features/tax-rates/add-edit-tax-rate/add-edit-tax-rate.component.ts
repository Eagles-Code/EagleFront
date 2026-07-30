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
import { finalize } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { TaxRateDetailDto } from '../../../core/models/tax-rate.model';
import { TaxApplicationType, type TaxApplicationTypeValue } from '../../../core/models/tax-rate.model';
import { TaxRatesService } from '../../../core/tax-rates/tax-rates.service';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';

const PREVIEW_BASE_PRICE = 100;

@Component({
  selector: 'app-add-edit-tax-rate',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-tax-rate.component.html',
  styleUrl: './add-edit-tax-rate.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditTaxRateComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly taxApi = inject(TaxRatesService);
  private readonly reportCurrency = inject(ReportCurrencyService);

  protected readonly TaxApplicationType = TaxApplicationType;
  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    rate: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    applicationType: [TaxApplicationType.Exclusive as TaxApplicationTypeValue, [Validators.required]],
    isDefault: [false],
    isActive: [true],
  });

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'taxRateForm.breadcrumbCreate' : 'taxRateForm.breadcrumbEdit',
  );

  protected readonly preview = computed(() => {
    const rate = Number(this.form.controls.rate.value) || 0;
    const type = Number(this.form.controls.applicationType.value);
    const price = PREVIEW_BASE_PRICE;
    if (type === TaxApplicationType.Inclusive) {
      const taxAmount = rate > 0 ? (price * rate) / (100 + rate) : 0;
      return {
        price,
        taxAmount,
        total: price,
        isInclusive: true,
      };
    }
    const taxAmount = (price * rate) / 100;
    return {
      price,
      taxAmount,
      total: price + taxAmount,
      isInclusive: false,
    };
  });

  protected readonly previewRateLabel = computed(() => {
    const rate = Number(this.form.controls.rate.value) || 0;
    return rate.toFixed(2);
  });

  /** Saved organization default currency, falling back to the static label. */
  protected readonly previewCurrencyLabel = computed(
    () => this.reportCurrency.defaultCurrencyCode() ?? this.i18n.translate('taxRateForm.previewCurrency'),
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('taxRateForm.noPermission'), 'add-edit-tax-rate-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.reportCurrency.ensureContext().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    if (!this.isCreate() && this.publicId() && this.canAccessPage()) {
      this.loadDetail(this.publicId()!);
    }
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Tax.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate() ? this.auth.hasPermission('Core.Tax.Create') : this.auth.hasPermission('Core.Tax.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate() ? this.auth.hasPermission('Core.Tax.Create') : this.auth.hasPermission('Core.Tax.View');
  }

  protected canEditIsActive(): boolean {
    return !this.isCreate();
  }

  protected activityStatusHint(): string {
    return this.form.controls.isActive.value
      ? this.i18n.translate('taxRateForm.activityOn')
      : this.i18n.translate('taxRateForm.activityOff');
  }

  protected selectApplicationType(type: TaxApplicationTypeValue): void {
    if (!this.hasSavePermission()) {
      return;
    }
    this.form.controls.applicationType.setValue(type);
    this.form.controls.applicationType.markAsTouched();
  }

  protected formatMoney(value: number): string {
    return value.toFixed(2);
  }

  private loadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.taxApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: TaxRateDetailDto): void {
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      rate: d.rate,
      applicationType: d.applicationType,
      isDefault: d.isDefault,
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    if (!this.hasSavePermission()) {
      this.form.disable({ emitEvent: false });
    } else {
      this.form.controls.code.enable({ emitEvent: false });
    }
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/tax-rates');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();
    const rate = Number(raw.rate);

    this.saving.set(true);
    if (this.isCreate()) {
      this.taxApi
        .create({
          nameAr,
          nameEn,
          rate,
          applicationType: raw.applicationType as TaxRateDetailDto['applicationType'],
          isDefault: raw.isDefault,
        })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/tax-rates', newId, 'edit'], { replaceUrl: true });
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
    const code = raw.code.trim();
    if (!code) {
      this.saving.set(false);
      this.error.set(this.i18n.translate('taxRateForm.errorMissingCode'));
      return;
    }
    this.taxApi
      .update(pid, {
        code,
        nameAr,
        nameEn,
        rate,
        applicationType: raw.applicationType as TaxRateDetailDto['applicationType'],
        isDefault: raw.isDefault,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('taxRateForm.saveSuccess'));
          this.loadDetail(pid);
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
        return this.i18n.translate('taxRateForm.errorForbidden');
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
