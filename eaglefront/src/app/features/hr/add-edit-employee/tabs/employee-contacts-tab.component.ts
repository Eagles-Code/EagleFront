import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { FORM_VALIDATION } from '../../../../core/forms/form-validation.keys';
import { optionalPhoneValidators } from '../../../../core/forms/phone.validators';
import { revealFormValidationErrors } from '../../../../core/forms/reveal-form-validation.util';
import { AuthService } from '../../../../core/auth/auth.service';
import { finalize } from 'rxjs/operators';
import { EmployeeContactInfoService } from '../../../../core/hr/employee-contact-info.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { resolveEmployeeContactsError } from '../../employee.util';

@Component({
  selector: 'app-employee-contacts-tab',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './employee-contacts-tab.component.html',
  styleUrls: ['./employee-contacts-tab.component.scss', '../../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeContactsTabComponent {
  readonly employeePublicId = input.required<string>();
  readonly canSave = input(false);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(EmployeeContactInfoService);
  private readonly auth = inject(AuthService);
  protected readonly i18n = inject(I18nService);

  protected readonly phoneFieldErrorKeys = FORM_VALIDATION.phone;

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    personalMobile: ['', Validators.maxLength(20)],
    personalEmail: ['', Validators.maxLength(250)],
    emergencyContactName: ['', Validators.maxLength(250)],
    emergencyRelationship: [''],
    emergencyPhone: ['', Validators.maxLength(20)],
    city: ['', Validators.maxLength(250)],
    district: ['', Validators.maxLength(250)],
    addressDetails: ['', Validators.maxLength(500)],
  });

  constructor() {
    effect(() => {
      const country = this.auth.user()?.systemUiPreferences?.defaultCountryCode;
      const validators = optionalPhoneValidators(country);
      for (const key of ['personalMobile', 'emergencyPhone'] as const) {
        this.form.controls[key].setValidators(validators);
        this.form.controls[key].updateValueAndValidity({ emitEvent: false });
      }
    });

    effect(() => {
      const pid = this.employeePublicId();
      if (pid) {
        this.load(pid);
      }
    });
  }

  trySave(): void {
    if (!this.canSave()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    this.showFieldErrors.set(false);
    const pid = this.employeePublicId();
    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.api
      .upsert(pid, {
        personalMobile: raw.personalMobile.trim() || null,
        personalEmail: raw.personalEmail.trim() || null,
        emergencyContactName: raw.emergencyContactName.trim() || null,
        emergencyRelationship: raw.emergencyRelationship.trim() || null,
        emergencyPhone: raw.emergencyPhone.trim() || null,
        city: raw.city.trim() || null,
        district: raw.district.trim() || null,
        addressDetails: raw.addressDetails.trim() || null,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.saved.emit(),
        error: (err: unknown) => this.saveFailed.emit(resolveEmployeeContactsError(err, this.i18n)),
      });
  }

  private load(employeePublicId: string): void {
    this.loading.set(true);
    this.api
      .get(employeePublicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.form.patchValue({
            personalMobile: d.personalMobile ?? '',
            personalEmail: d.personalEmail ?? '',
            emergencyContactName: d.emergencyContactName ?? '',
            emergencyRelationship: d.emergencyRelationship ?? '',
            emergencyPhone: d.emergencyPhone ?? '',
            city: d.city ?? '',
            district: d.district ?? '',
            addressDetails: d.addressDetails ?? '',
          });
        },
        error: () => {
          /* empty profile is valid */
        },
      });
  }
}
