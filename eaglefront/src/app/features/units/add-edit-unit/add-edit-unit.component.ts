import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { UnitDetailDto } from '../../../core/models/unit.model';
import { UnitsService } from '../../../core/units/units.service';

@Component({
  selector: 'app-add-edit-unit',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-unit.component.html',
  styleUrl: './add-edit-unit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditUnitComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly unitsApi = inject(UnitsService);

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
    isActive: [true],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'unitForm.pageTitleCreate' : 'unitForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'unitForm.pageSubtitleCreate' : 'unitForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'unitForm.breadcrumbCreate' : 'unitForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('unitForm.noPermission'), 'add-edit-unit-perm-0');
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
    if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
      this.loadDetail(this.publicId()!);
    }
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Catalog.Unit.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Catalog.Unit.Create')
      : this.auth.hasPermission('Catalog.Unit.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Catalog.Unit.Create')
      : this.auth.hasPermission('Catalog.Unit.View');
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('unitForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('unitForm.activityOn')
      : this.i18n.translate('unitForm.activityOff');
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/products/units');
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

    this.saving.set(true);
    if (this.isCreate()) {
      this.unitsApi
        .create({ nameAr, nameEn })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/products/units', newId, 'edit'], { replaceUrl: true });
          },
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }

    const pid = this.publicId();
    const code = raw.code?.trim();
    if (!pid || !code) {
      this.saving.set(false);
      this.error.set(this.i18n.translate('login.errors.generic'));
      return;
    }
    this.unitsApi
      .update(pid, {
        code,
        nameAr,
        nameEn,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('unitForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.unitsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: UnitDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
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
        return this.i18n.translate('unitForm.errorForbidden');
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
