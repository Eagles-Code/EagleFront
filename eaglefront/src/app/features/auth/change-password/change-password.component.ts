import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize, map, startWith } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { LocaleId } from '../../../core/i18n/locale.util';
import { ThemeService } from '../../../core/theme/theme.service';
import type { ThemeId } from '../../../core/theme/theme.constants';

function passwordPolicyPattern(): RegExp {
  return /^(?=.*\d)(?=.*[^A-Za-z0-9\s]).{6,}$/;
}

function strengthTierFromPassword(pw: string): number {
  if (!pw) {
    return 0;
  }
  let n = 0;
  if (pw.length >= 6) {
    n++;
  }
  if (/[0-9]/.test(pw)) {
    n++;
  }
  if (/[^A-Za-z0-9\s]/.test(pw)) {
    n++;
  }
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) {
    n++;
  }
  return Math.min(4, n);
}

@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './change-password.component.html',
  styleUrl: './change-password.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly themeSvc = inject(ThemeService);

  protected readonly currentYear = new Date().getFullYear();
  protected readonly lang = this.i18n.lang;
  protected readonly theme = this.themeSvc.theme;

  protected readonly errorMessage = signal<string | null>(null);
  protected readonly pending = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly currentPasswordVisible = signal(false);
  protected readonly newPasswordVisible = signal(false);
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly form = this.fb.nonNullable.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: [
        '',
        [Validators.required, Validators.minLength(6), Validators.pattern(passwordPolicyPattern())],
      ],
    },
    {
      validators: (group) => {
        const cur = group.get('currentPassword')?.value ?? '';
        const newPw = group.get('newPassword')?.value ?? '';
        if (cur.length > 0 && newPw.length > 0 && cur === newPw) {
          return { sameAsOld: true };
        }
        return null;
      },
    },
  );

  private readonly newPasswordValue = toSignal(
    this.form.controls.newPassword.valueChanges.pipe(
      startWith(this.form.controls.newPassword.value),
      map(() => this.form.controls.newPassword.getRawValue()),
    ),
    { initialValue: '' },
  );

  protected readonly strengthTier = computed(() => strengthTierFromPassword(this.newPasswordValue()));

  constructor() {
    this.form.controls.currentPassword.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.errorMessage.set(null);
    });
    this.form.controls.newPassword.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.errorMessage.set(null);
    });
  }

  protected setLang(code: LocaleId): void {
    this.i18n.use(code);
  }

  protected setTheme(id: ThemeId): void {
    this.themeSvc.setTheme(id);
  }

  protected toggleCurrentPasswordVisible(): void {
    this.currentPasswordVisible.update((v) => !v);
  }

  protected toggleNewVisible(): void {
    this.newPasswordVisible.update((v) => !v);
  }

  protected submit(): void {
    this.errorMessage.set(null);
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const { currentPassword, newPassword } = this.form.getRawValue();
    this.pending.set(true);
    this.auth
      .resetPassword({ currentPassword, newPassword })
      .pipe(finalize(() => this.pending.set(false)))
      .subscribe({
        next: () => {
          void this.router.navigateByUrl('/app/profile');
        },
        error: (err: unknown) => {
          if (err instanceof ApiBusinessError) {
            this.errorMessage.set(err.message);
            return;
          }
          if (err instanceof HttpErrorResponse) {
            this.errorMessage.set(this.i18n.translate('changePassword.errors.network'));
            return;
          }
          this.errorMessage.set(this.i18n.translate('changePassword.errors.generic'));
        },
      });
  }
}
