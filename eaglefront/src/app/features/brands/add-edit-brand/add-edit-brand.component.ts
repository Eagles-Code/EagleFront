import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { BrandsService } from '../../../core/brands/brands.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BrandDetailDto } from '../../../core/models/brand.model';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

@Component({
  selector: 'app-add-edit-brand',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-brand.component.html',
  styleUrl: './add-edit-brand.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditBrandComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly brandsApi = inject(BrandsService);

  private logoObjectUrl: string | null = null;

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly serverLogoUrl = signal<string | null>(null);
  protected readonly pendingLogoFile = signal<File | null>(null);
  protected readonly logoPreviewUrl = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    isActive: [true],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'brandForm.pageTitleCreate' : 'brandForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'brandForm.pageSubtitleCreate' : 'brandForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'brandForm.breadcrumbCreate' : 'brandForm.breadcrumbEdit',
  );

  protected readonly resolvedLogoSrc = computed(() => {
    const local = this.logoPreviewUrl();
    if (local) {
      return local;
    }
    const server = this.serverLogoUrl()?.trim();
    if (!server) {
      return null;
    }
    if (/^https?:\/\//i.test(server)) {
      return server;
    }
    const base = environment.apiBaseUrl.replace(/\/$/, '');
    const path = server.startsWith('/') ? server : `/${server}`;
    return `${base}${path}`;
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('brandForm.noPermission'), 'add-edit-brand-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadInitialDetail(),
      error: () => this.loadInitialDetail(),
    });

    this.destroyRef.onDestroy(() => this.revokeLogoPreview());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Catalog.Brand.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Catalog.Brand.Create')
      : this.auth.hasPermission('Catalog.Brand.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Catalog.Brand.Create')
      : this.auth.hasPermission('Catalog.Brand.View');
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('brandForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('brandForm.activityOn')
      : this.i18n.translate('brandForm.activityOff');
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/products/brands');
  }

  protected onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }    if (!file.type.startsWith('image/')) {
      this.error.set(this.i18n.translate('brandForm.logoInvalidType'));
      input.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.error.set(this.i18n.translate('brandForm.logoTooLarge'));
      input.value = '';
      return;
    }    this.pendingLogoFile.set(file);
    this.revokeLogoPreview();
    this.logoObjectUrl = URL.createObjectURL(file);
    this.logoPreviewUrl.set(this.logoObjectUrl);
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
    const logoImage = this.pendingLogoFile();

    this.saving.set(true);
    if (this.isCreate()) {
      this.brandsApi
        .create({ nameAr, nameEn, logoImage })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/products/brands', newId, 'edit'], { replaceUrl: true });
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
    this.brandsApi
      .update(pid, {
        code: raw.code.trim(),
        nameAr,
        nameEn,
        isActive: raw.isActive,
        logoImage,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('brandForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadInitialDetail(): void {
    if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
      this.loadDetail(this.publicId()!);
    }
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.brandsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: BrandDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.serverLogoUrl.set(d.logoUrl);
    this.pendingLogoFile.set(null);
    this.revokeLogoPreview();
    this.logoPreviewUrl.set(null);
  }

  private revokeLogoPreview(): void {
    if (this.logoObjectUrl) {
      URL.revokeObjectURL(this.logoObjectUrl);
      this.logoObjectUrl = null;
    }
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
        return this.i18n.translate('brandForm.errorForbidden');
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
