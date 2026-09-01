import { createToastSuccessSignal, createToastErrorSignal } from '../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../core/ui/toast-feedback.util';
import { ToastService } from '../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../core/forms/reveal-form-validation.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, of, throwError } from 'rxjs';
import { catchError, finalize, switchMap, take } from 'rxjs/operators';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import { AuthService } from '../../core/auth/auth.service';
import { CurrencyLookupService } from '../../core/currencies/currency-lookup.service';
import { shouldShowFieldError } from '../../core/forms/field-error.util';
import { optionalDescriptionValidators } from '../../core/forms/description.validators';
import { optionalEmailValidator } from '../../core/forms/email.validators';
import { entityNameValidators } from '../../core/forms/entity-name.validators';
import { FORM_VALIDATION } from '../../core/forms/form-validation.keys';
import { optionalPhoneValidators } from '../../core/forms/phone.validators';
import { FormFieldFooterComponent } from '../../core/forms/form-field-footer.component';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';
import type { OrganizationDetailDto } from '../../core/models/organization.model';
import { OrganizationService } from '../../core/organizations/organization.service';
import { mergeOrganizationCurrencyLookup, normalizeGuidString } from '../../core/organizations/organization-dto-normalize';
import { environment } from '../../../environments/environment';

function optionalUrlValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = (control.value ?? '').toString().trim();
    if (!raw) {
      return null;
    }
    const candidate = /:\/\//.test(raw) ? raw : `https://${raw}`;
    try {
      const u = new URL(candidate);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return { url: true };
      }
      return null;
    } catch {
      return { url: true };
    }
  };
}

@Component({
  selector: 'app-organization-profile',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './organization-profile.component.html',
  styleUrl: './organization-profile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationProfileComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  private readonly orgApi = inject(OrganizationService);
  private readonly currencyApi = inject(CurrencyLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  private logoObjectUrl: string | null = null;
  private initialLoadScheduled = false;
  private userHydrationRequested = false;

  protected readonly loading = signal(true);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly publicId = signal<string | null>(null);
  protected readonly currencies = signal<CodeLookupItem[]>([]);

  protected readonly isActive = signal(true);
  protected readonly serverLogoUrl = signal<string | null>(null);
  protected readonly pendingLogoFile = signal<File | null>(null);
  protected readonly logoPreviewUrl = signal<string | null>(null);

  protected readonly phoneFieldErrorKeys = FORM_VALIDATION.phone;

  protected readonly form = this.fb.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', entityNameValidators()],
    nameEn: ['', entityNameValidators()],
    descriptionAr: ['', optionalDescriptionValidators()],
    descriptionEn: ['', optionalDescriptionValidators()],
    email: ['', optionalEmailValidator()],
    website: ['', optionalUrlValidator()],
    phoneNumber: [''],
    mobileNumber: [''],
    whatsAppNumber: [''],
    address: [''],
    city: [''],
    commercialRegistration: [''],
    taxNumber: [''],
    defaultCurrencyPublicId: [''],
  });

  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly resolvedLogoSrc = computed(() => {
    const local = this.logoPreviewUrl();
    if (local) {
      return local;
    }
    const raw = this.serverLogoUrl();
    if (!raw?.trim()) {
      return null;
    }
    const u = raw.trim();
    if (u.startsWith('http://') || u.startsWith('https://')) {
      return u;
    }
    const base = environment.apiBaseUrl.replace(/\/$/, '');
    return u.startsWith('/') ? `${base}${u}` : `${base}/${u}`;
  });

  constructor() {
    effect(() => {
      const country = this.auth.user()?.systemUiPreferences?.defaultCountryCode;
      this.applyPhoneValidators(country);
    });

    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('organizationProfile.noPermission'), 'organization-profile-perm-0');
      }
      if (!this.hasEditPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('organizationProfile.noEditPermission'), 'organization-profile-perm-1');
      }
    });

    effect(() => {
      const user = this.auth.user();
      if (user === null) {
        untracked(() => {
          if (this.userHydrationRequested) {
            return;
          }
          this.userHydrationRequested = true;
          if (!this.auth.hasAccessToken()) {
            this.loading.set(false);
            return;
          }
          this.auth.loadCurrentUser().pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe({
            error: () => {
              this.loading.set(false);
              this.error.set(this.i18n.translate('organizationProfile.loadError'));
            },
          });
        });
        return;
      }
      untracked(() => {
        if (this.initialLoadScheduled) {
          return;
        }
        this.initialLoadScheduled = true;
        if (!this.hasViewPermission()) {
          this.loading.set(false);
          return;
        }
        this.reloadFromApi();
      });
    });

    this.destroyRef.onDestroy(() => {
      this.revokeLogoPreview();
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Organization.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Organization.Edit');
  }

  protected currencyLabel(c: CodeLookupItem): string {
    return this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
  }

  protected reloadFromApi(): void {
    this.loading.set(true);
    this.orgApi
      .getLookup()
      .pipe(
        switchMap((items) => {
          const sorted = [...items].sort((a, b) => a.code.localeCompare(b.code));
          const first = sorted[0];
          if (!first) {
            this.publicId.set(null);
            return throwError(() => new Error('empty-lookup'));
          }
          const pid = normalizeGuidString(first.publicId) || first.publicId;
          this.publicId.set(pid);
          return forkJoin({
            detail: this.orgApi.getDetail(pid),
            currencies: this.currencyApi.getLookup().pipe(catchError(() => of<CodeLookupItem[]>([]))),
          });
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ detail, currencies }) => {
          const merged = mergeOrganizationCurrencyLookup(currencies, detail);
          this.currencies.set(merged);
          this.patchDetailFromDto(detail);
          this.syncEditability();
        },
        error: (err: unknown) => {
          if (err instanceof Error && err.message === 'empty-lookup') {
            this.error.set(this.i18n.translate('organizationProfile.emptyLookup'));
            return;
          }
          this.error.set(this.resolveLoadError(err));
        },
      });
  }

  private patchDetailFromDto(d: OrganizationDetailDto): void {
    this.form.patchValue({
      code: d.code ?? '',
      nameAr: d.nameAr ?? '',
      nameEn: d.nameEn ?? '',
      descriptionAr: d.descriptionAr ?? '',
      descriptionEn: d.descriptionEn ?? '',
      email: d.email ?? '',
      website: d.website ?? '',
      phoneNumber: d.phoneNumber ?? '',
      mobileNumber: d.mobileNumber ?? '',
      whatsAppNumber: d.whatsAppNumber ?? '',
      address: d.address ?? '',
      city: d.city ?? '',
      commercialRegistration: d.commercialRegistration ?? '',
      taxNumber: d.taxNumber ?? '',
      defaultCurrencyPublicId: normalizeGuidString(d.defaultCurrencyPublicId),
    });
    this.isActive.set(!!d.isActive);
    this.serverLogoUrl.set(d.logoUrl ?? null);
    this.pendingLogoFile.set(null);
    this.revokeLogoPreview();
    this.logoPreviewUrl.set(null);
  }

  private applyDetail(d: OrganizationDetailDto): void {
    this.patchDetailFromDto(d);
    this.syncEditability();
  }

  protected onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    this.pendingLogoFile.set(file);
    this.revokeLogoPreview();
    this.logoObjectUrl = URL.createObjectURL(file);
    this.logoPreviewUrl.set(this.logoObjectUrl);
  }

  private revokeLogoPreview(): void {
    if (this.logoObjectUrl) {
      URL.revokeObjectURL(this.logoObjectUrl);
      this.logoObjectUrl = null;
    }
  }

  protected onActiveToggle(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.isActive.set(checked);
  }

  protected confirmStopService(): void {
    if (!this.hasEditPermission()) {
      return;
    }
    if (!window.confirm(this.i18n.translate('organizationProfile.dangerConfirm'))) {
      return;
    }
    this.isActive.set(false);
  }

  protected save(): void {
    const pid = this.publicId();
    if (!pid || !this.hasEditPermission() || this.saving()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    this.saving.set(true);
    this.form.disable({ emitEvent: false });
    const fd = this.buildFormData();
    this.orgApi
      .update(pid, fd)
      .pipe(
        switchMap(() => this.orgApi.getDetail(pid)),
        take(1),
        finalize(() => {
          this.saving.set(false);
          this.syncEditability();
        }),
      )
      .subscribe({
        next: (detail) => {
          this.currencies.set(mergeOrganizationCurrencyLookup(this.currencies(), detail));
          this.applyDetail(detail);
          this.success.set(this.i18n.translate('organizationProfile.saveSuccess'));
        },
        error: (err: unknown) => {
          this.error.set(this.resolveSaveError(err));
        },
      });
  }

  private buildFormData(): FormData {
    const fd = new FormData();
    const append = (key: string, value: string) => {
      fd.append(key, value);
    };
    const v = this.form.getRawValue();
    append('Code', (v.code ?? '').trim());
    append('NameAr', (v.nameAr ?? '').trim());
    append('NameEn', (v.nameEn ?? '').trim());
    append('DescriptionAr', (v.descriptionAr ?? '').trim());
    append('DescriptionEn', (v.descriptionEn ?? '').trim());
    append('Email', (v.email ?? '').trim());
    append('Website', (v.website ?? '').trim());
    append('PhoneNumber', (v.phoneNumber ?? '').trim());
    append('MobileNumber', (v.mobileNumber ?? '').trim());
    append('WhatsAppNumber', (v.whatsAppNumber ?? '').trim());
    append('Address', (v.address ?? '').trim());
    append('City', (v.city ?? '').trim());
    append('CommercialRegistration', (v.commercialRegistration ?? '').trim());
    append('TaxNumber', (v.taxNumber ?? '').trim());
    const cur = (v.defaultCurrencyPublicId ?? '').trim();
    if (cur) {
      append('DefaultCurrencyPublicId', normalizeGuidString(cur));
    }
    append('IsActive', this.isActive() ? 'true' : 'false');
    const logo = this.pendingLogoFile();
    if (logo) {
      fd.append('LogoImage', logo, logo.name);
    }
    return fd;
  }

  private applyPhoneValidators(countryCode: string | null | undefined): void {
    const validators = optionalPhoneValidators(countryCode);
    for (const key of ['phoneNumber', 'mobileNumber', 'whatsAppNumber'] as const) {
      this.form.controls[key].setValidators(validators);
      this.form.controls[key].updateValueAndValidity({ emitEvent: false });
    }
  }

  private syncEditability(): void {
    if (!this.hasEditPermission()) {
      this.form.disable({ emitEvent: false });
    } else {
      this.form.enable({ emitEvent: false });
    }
    this.form.controls.code.disable({ emitEvent: false });
  }

  private resolveLoadError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('organizationProfile.errorForbidden');
      }
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    return this.i18n.translate('organizationProfile.loadError');
  }

  private resolveSaveError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('organizationProfile.errorForbidden');
      }
      const body = err.error;
      if (body && typeof body === 'object') {
        const ve = (body as ApiResponse<unknown>).validationErrors;
        if (ve) {
          for (const key of Object.keys(ve)) {
            const first = ve[key]?.[0];
            if (first?.message) {
              return first.message;
            }
          }
        }
        const msg = (body as ApiResponse<unknown>).message;
        if (typeof msg === 'string' && msg.trim()) {
          return msg.trim();
        }
      }
    }
    if (err instanceof ApiBusinessError) {
      const v = err.validationErrors;
      if (v) {
        for (const key of Object.keys(v)) {
          const first = v[key]?.[0];
          if (first?.message) {
            return first.message;
          }
        }
      }
      return err.message;
    }
    return this.i18n.translate('login.errors.generic');
  }
}
