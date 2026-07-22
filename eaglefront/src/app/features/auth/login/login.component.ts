import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, switchMap, tap } from 'rxjs';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { LocaleId } from '../../../core/i18n/locale.util';
import { NotificationSoundService } from '../../../core/notifications/notification-sound.service';
import { ThemeService } from '../../../core/theme/theme.service';
import type { ThemeId } from '../../../core/theme/theme.constants';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly i18n = inject(I18nService);
  private readonly themeSvc = inject(ThemeService);
  private readonly notificationSound = inject(NotificationSoundService);

  protected readonly appVersion = '0.0.0';
  protected readonly currentYear = new Date().getFullYear();
  protected readonly lang = this.i18n.lang;
  protected readonly theme = this.themeSvc.theme;

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly pending = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly form = this.fb.nonNullable.group({
    userNameOrEmail: ['', [Validators.required]],
    password: ['', [Validators.required]],
    branchPublicId: [''],
    rememberMe: [false],
  });

  constructor() {
    afterNextRender(() => {
      this.branchLookup.getLookup().subscribe({
        next: (items) => this.branches.set(items),
        error: () => this.branches.set([]),
      });
    });
  }

  protected setLang(code: LocaleId): void {
    this.i18n.use(code);
  }

  protected setTheme(id: ThemeId): void {
    this.themeSvc.setTheme(id);
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? `${b.nameEn} (${b.code})` : `${b.nameAr} (${b.code})`;
  }

  protected togglePasswordVisible(): void {
    this.passwordVisible.update((v: boolean) => !v);
  }

  protected onForgotPasswordClick(event: Event): void {
    event.preventDefault();
  }

  protected onHelpClick(): void {
    // يمكن لاحقاً فتح مركز المساعدة أو البريد.
  }

  protected submit(): void {
    this.errorMessage.set(null);
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const branch = raw.branchPublicId.trim();
    this.notificationSound.warmUp();
    this.pending.set(true);
    this.auth
      .login({
        userNameOrEmail: raw.userNameOrEmail.trim(),
        password: raw.password,
        branchPublicId: branch.length > 0 ? branch : null,
        branchCode: null,
      })
      .pipe(
        tap((data) => this.auth.persistSessionAfterLogin(data, branch.length > 0 ? branch : null)),
        switchMap(() => this.auth.loadCurrentUser()),
        finalize(() => this.pending.set(false)),
      )
      .subscribe({
        next: () => void this.router.navigateByUrl('/app'),
        error: (err: unknown) => {
          if (err instanceof ApiBusinessError) {
            this.errorMessage.set(err.message);
            return;
          }
          if (err instanceof HttpErrorResponse) {
            this.errorMessage.set(this.i18n.translate('login.errors.network'));
            return;
          }
          this.errorMessage.set(this.i18n.translate('login.errors.generic'));
        },
      });
  }
}
