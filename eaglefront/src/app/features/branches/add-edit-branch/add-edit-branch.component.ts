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
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchDetailDto } from '../../../core/models/branch.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import { BranchesService } from '../../../core/branches/branches.service';
import { CountriesLookupService } from '../../../core/countries/countries-lookup.service';
import { OrganizationService } from '../../../core/organizations/organization.service';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';

@Component({
  selector: 'app-add-edit-branch',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-branch.component.html',
  styleUrl: './add-edit-branch.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditBranchComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly branchesApi = inject(BranchesService);
  private readonly orgApi = inject(OrganizationService);
  private readonly countriesApi = inject(CountriesLookupService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly organizations = signal<CodeLookupItem[]>([]);
  protected readonly countries = signal<CodeLookupItem[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    organizationPublicId: ['', [Validators.required]],
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    countryPublicId: [''],
    isActive: [true],
    isMain: [false],
  });

  protected readonly canEditIsActive = computed(() => !this.isCreate());

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('branchForm.noPermission'), 'add-edit-branch-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Branch.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate() ? this.auth.hasPermission('Core.Branch.Create') : this.auth.hasPermission('Core.Branch.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate() ? this.auth.hasPermission('Core.Branch.Create') : this.auth.hasPermission('Core.Branch.View');
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);    forkJoin({
      orgs: this.orgApi.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
      countries: this.countriesApi.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
    })
      .pipe(
        finalize(() => this.catalogLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ orgs, countries }) => {
          this.organizations.set(orgs);
          this.countries.set(countries);
          if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
            this.loadDetail(this.publicId()!);
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.branchesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: BranchDetailDto): void {
    const country = d.countryPublicId ? normalizeGuidString(d.countryPublicId) || d.countryPublicId : '';
    this.form.patchValue({
      organizationPublicId: normalizeGuidString(d.organizationPublicId) || d.organizationPublicId,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      countryPublicId: country,
      isActive: d.isActive,
      isMain: d.isMain,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
  }

  protected orgLabel(o: CodeLookupItem): string {
    return this.lang() === 'en' ? o.nameEn : o.nameAr;
  }

  protected countryLabel(c: CodeLookupItem): string {
    return this.lang() === 'en' ? c.nameEn : c.nameAr;
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/branches');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const orgId = raw.organizationPublicId.trim();
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();
    const countryRaw = raw.countryPublicId.trim();
    const countryPublicId = countryRaw.length ? countryRaw : null;

    this.saving.set(true);
    if (this.isCreate()) {
      this.branchesApi
        .create({
          organizationPublicId: orgId,
          nameAr,
          nameEn,
          countryPublicId,
          isMain: raw.isMain,
        })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/branches', newId, 'edit'], { replaceUrl: true });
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
      this.error.set(this.i18n.translate('branchForm.errorMissingCode'));
      return;
    }
    this.branchesApi
      .update(pid, {
        code,
        organizationPublicId: orgId,
        nameAr,
        nameEn,
        countryPublicId,
        isMain: raw.isMain,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('branchForm.saveSuccess'));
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
        return this.i18n.translate('branchForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private validationMessagesFromBody(body: unknown): string | null {
    if (!body || typeof body !== 'object') {
      return null;
    }
    const o = body as { validationErrors?: unknown; message?: unknown };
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
