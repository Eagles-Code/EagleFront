import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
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
import {
  arabicNameValidators,
  codeValidators,
  englishNameValidators,
} from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { RolesService } from '../../../core/roles/roles.service';

@Component({
  selector: 'app-add-edit-role',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-role.component.html',
  styleUrl: './add-edit-role.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditRoleComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly rolesApi = inject(RolesService);

  protected readonly publicId = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isActive = signal(true);
  protected readonly isSystemRole = signal(false);

  protected readonly isCreate = computed(() => !this.publicId());

  protected readonly form = this.fb.nonNullable.group({
    code: ['', codeValidators()],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
  });

  protected readonly shouldShowFieldError = shouldShowFieldError;

  constructor() {
    effect(() => {
      if (!this.canViewForm()) {
        toastPermissionWarning(this.toast, this.i18n.translate('roleForm.noEditPermission'), 'add-edit-role-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((pm) => {
      const id = pm.get('publicId');
      this.publicId.set(id && id !== 'new' ? id : null);
      if (this.publicId()) {
        this.loadRole(this.publicId()!);
      } else {
        this.resetForm();
      }
    });
  }

  protected canSave(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Core.Role.Create')
      : this.auth.hasPermission('Core.Role.Edit');
  }

  protected canViewForm(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Core.Role.Create')
      : this.auth.hasPermission('Core.Role.Edit');
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/role-management');
  }

  protected submit(): void {
    if (!this.canSave()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const c = raw.code.trim();
    const ar = raw.nameAr.trim();
    const en = raw.nameEn.trim();
    this.saving.set(true);
    this.form.disable({ emitEvent: false });
    if (this.isCreate()) {
      this.rolesApi
        .createRole({ code: c, nameAr: ar, nameEn: en })
        .pipe(
          finalize(() => {
            this.saving.set(false);
            this.restoreFormEnableState();
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (newId) =>
            void this.router.navigateByUrl(`/app/role-management/${newId}/permissions`),
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }
    const id = this.publicId();
    if (!id) {
      this.saving.set(false);
      return;
    }
    this.rolesApi
      .updateRole(id, {
        publicId: id,
        code: c,
        nameAr: ar,
        nameEn: en,
        isActive: this.isActive(),
      })
      .pipe(
        finalize(() => {
          this.saving.set(false);
          this.restoreFormEnableState();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => void this.router.navigateByUrl(`/app/role-management/${id}`),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected canOpenPermissions(): boolean {
    return this.auth.hasPermission('Core.Role.Edit');
  }

  protected goToPermissions(): void {
    const id = this.publicId();
    if (!id || !this.canOpenPermissions()) {
      return;
    }
    void this.router.navigateByUrl(`/app/role-management/${id}/permissions`);
  }

  protected onActiveToggle(checked: boolean): void {
    this.isActive.set(checked);
  }

  private loadRole(id: string): void {
    this.loading.set(true);    this.rolesApi
      .getByPublicId(id)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dto) => {
          this.form.patchValue({
            code: dto.code,
            nameAr: dto.nameAr,
            nameEn: dto.nameEn,
          });
          this.isActive.set(dto.isActive);
          this.isSystemRole.set(dto.isSystemRole);
          if (dto.isSystemRole) {
            this.form.controls.code.disable({ emitEvent: false });
          } else {
            this.form.controls.code.enable({ emitEvent: false });
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resetForm(): void {
    this.form.reset({ code: '', nameAr: '', nameEn: '' });
    this.form.controls.code.enable({ emitEvent: false });
    this.isActive.set(true);
    this.isSystemRole.set(false);
  }

  private restoreFormEnableState(): void {
    this.form.enable({ emitEvent: false });
    if (!this.isCreate() && this.isSystemRole()) {
      this.form.controls.code.disable({ emitEvent: false });
    }
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('roleManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
