import { createTransientMessageSignal } from '../../../core/ui/transient-message.util';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import { AppButtonComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';

const PREVIEW_BASE_PRICE = 100;

@Component({
  selector: 'app-tax-rate-details',
  imports: [
    RouterLink,
    TranslatePipe,
    ReactiveFormsModule,
    FormFieldFooterComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './tax-rate-details.component.html',
  styleUrl: './tax-rate-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxRateDetailsComponent {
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

  protected readonly loading = signal(true);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = createTransientMessageSignal();
  protected readonly publicId = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    code: ['', [Validators.required]],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    rate: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    applicationType: [TaxApplicationType.Exclusive as TaxApplicationTypeValue, [Validators.required]],
    isDefault: [false],
    isActive: [true],
  });

  protected readonly preview = computed(() => {
    const rate = Number(this.form.controls.rate.value) || 0;
    const type = Number(this.form.controls.applicationType.value);
    const price = PREVIEW_BASE_PRICE;
    if (type === TaxApplicationType.Inclusive) {
      const taxAmount = rate > 0 ? (price * rate) / (100 + rate) : 0;
      return { price, taxAmount, total: price, isInclusive: true };
    }
    const taxAmount = (price * rate) / 100;
    return { price, taxAmount, total: price + taxAmount, isInclusive: false };
  });

  protected readonly previewRateLabel = computed(() => {
    const rate = Number(this.form.controls.rate.value) || 0;
    return rate.toFixed(2);
  });

  protected readonly pageTitle = computed(() => {
    const code = this.form.controls.code.value.trim();
    return code || this.i18n.translate('taxRateDetails.pageTitle');
  });

  protected readonly pageDescription = computed(() => this.i18n.translate('taxRateDetails.pageSubtitle'));

  /** Saved organization default currency, falling back to the static label. */
  protected readonly previewCurrencyLabel = computed(
    () => this.reportCurrency.defaultCurrencyCode() ?? this.i18n.translate('taxRateForm.previewCurrency'),
  );

  constructor() {
    const pid = this.route.snapshot.paramMap.get('publicId');
    this.publicId.set(pid);
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.reportCurrency.ensureContext().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    if (pid && this.hasViewPermission()) {
      this.loadDetail(pid);
    } else {
      this.loading.set(false);
    }
    this.updateFormDisabledState();
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Tax.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Tax.Edit');
  }

  protected activityStatusHint(): string {
    return this.form.controls.isActive.value
      ? this.i18n.translate('taxRateForm.activityOn')
      : this.i18n.translate('taxRateForm.activityOff');
  }

  protected statusSeverity(): 'success' | 'secondary' {
    return this.form.controls.isActive.value ? 'success' : 'secondary';
  }

  protected selectApplicationType(type: TaxApplicationTypeValue): void {
    if (!this.hasEditPermission()) {
      return;
    }
    this.form.controls.applicationType.setValue(type);
    this.form.controls.applicationType.markAsTouched();
  }

  protected formatMoney(value: number): string {
    return value.toFixed(2);
  }

  private loadDetail(publicId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.taxApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: TaxRateDetailDto): void {
    this.form.patchValue({
      code: d.code,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      rate: d.rate,
      applicationType: d.applicationType,
      isDefault: d.isDefault,
      isActive: d.isActive,
    });
    this.updateFormDisabledState();
  }

  private updateFormDisabledState(): void {
    if (this.hasEditPermission()) {
      this.form.enable({ emitEvent: false });
      return;
    }
    this.form.disable({ emitEvent: false });
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/tax-rates');
  }

  protected save(): void {
    if (!this.hasEditPermission()) {
      return;
    }
    this.success.set(null);
    this.error.set(null);
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const pid = this.publicId();
    if (!pid) {
      return;
    }
    const raw = this.form.getRawValue();
    const code = raw.code.trim();
    if (!code) {
      this.error.set(this.i18n.translate('taxRateDetails.errorMissingCode'));
      return;
    }
    this.saving.set(true);
    this.taxApi
      .update(pid, {
        code,
        nameAr: raw.nameAr.trim(),
        nameEn: raw.nameEn.trim(),
        rate: Number(raw.rate),
        applicationType: raw.applicationType as TaxRateDetailDto['applicationType'],
        isDefault: raw.isDefault,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('taxRateDetails.saveSuccess'));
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
      if (err.status === 403) {
        return this.i18n.translate('taxRateDetails.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
