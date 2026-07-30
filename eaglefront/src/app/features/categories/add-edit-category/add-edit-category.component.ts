import { createToastErrorSignal, createToastSuccessSignal } from '../../../core/ui/transient-message.util';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { CategoriesService } from '../../../core/categories/categories.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CategoryDetailDto, CategoryLookupItem } from '../../../core/models/category.model';
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

@Component({
  selector: 'app-add-edit-category',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-category.component.html',
  styleUrl: './add-edit-category.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditCategoryComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly categoriesApi = inject(CategoriesService);

  private logoObjectUrl: string | null = null;

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly lookupLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly serverLogoUrl = signal<string | null>(null);
  protected readonly pendingLogoFile = signal<File | null>(null);
  protected readonly logoPreviewUrl = signal<string | null>(null);
  protected readonly parentOptions = signal<CategoryLookupItem[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    parentCategoryPublicId: [''],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    displayOrder: [0, [Validators.min(0)]],
    isActive: [true],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'categoryForm.pageTitleCreate' : 'categoryForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'categoryForm.pageSubtitleCreate' : 'categoryForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'categoryForm.breadcrumbCreate' : 'categoryForm.breadcrumbEdit',
  );

  protected readonly selectableParentOptions = computed(() => {
    const current = this.publicId();
    return this.parentOptions().filter((item) => item.publicId !== current);
  });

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
        toastPermissionWarning(this.toast, this.i18n.translate('categoryForm.noPermission'), 'add-edit-category-perm-0');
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
      next: () => this.loadInitialData(),
      error: () => this.loadInitialData(),
    });

    this.destroyRef.onDestroy(() => this.revokeLogoPreview());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Catalog.Category.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Catalog.Category.Create')
      : this.auth.hasPermission('Catalog.Category.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Catalog.Category.Create')
      : this.auth.hasPermission('Catalog.Category.View');
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('categoryForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('categoryForm.activityOn')
      : this.i18n.translate('categoryForm.activityOff');
  }

  protected parentLabel(item: CategoryLookupItem): string {
    const primary = this.i18n.lang() === 'en' ? item.nameEn : item.nameAr;
    return item.code ? `${primary} (${item.code})` : primary;
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/products/categories');
  }

  protected onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.error.set(this.i18n.translate('categoryForm.logoInvalidType'));
      input.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.error.set(this.i18n.translate('categoryForm.logoTooLarge'));
      input.value = '';
      return;
    }
    this.pendingLogoFile.set(file);
    this.revokeLogoPreview();
    this.logoObjectUrl = URL.createObjectURL(file);
    this.logoPreviewUrl.set(this.logoObjectUrl);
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
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();
    const parentCategoryPublicId = raw.parentCategoryPublicId.trim() || null;
    const displayOrder = Number(raw.displayOrder) || 0;
    const logoImage = this.pendingLogoFile();

    this.saving.set(true);
    if (this.isCreate()) {
      this.categoriesApi
        .create({ parentCategoryPublicId, nameAr, nameEn, displayOrder, logoImage })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/products/categories', newId, 'edit'], { replaceUrl: true });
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
    this.categoriesApi
      .update(pid, {
        code,
        parentCategoryPublicId,
        nameAr,
        nameEn,
        displayOrder,
        isActive: raw.isActive,
        logoImage,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('categoryForm.saveSuccess'));
          this.loadDetail(pid);
          this.loadParentOptions();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadInitialData(): void {
    if (!this.canAccessPage()) {
      return;
    }
    if (this.hasViewPermission()) {
      this.loadParentOptions();
    }
    if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
      this.loadDetail(this.publicId()!);
    }
  }

  private loadParentOptions(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.lookupLoading.set(true);
    this.categoriesApi
      .lookup({ includeInactive: true })
      .pipe(finalize(() => this.lookupLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.parentOptions.set(items),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.categoriesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: CategoryDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      parentCategoryPublicId: d.parentCategoryPublicId ?? '',
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      displayOrder: d.displayOrder,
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
        return this.i18n.translate('categoryForm.errorForbidden');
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
