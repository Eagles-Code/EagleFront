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
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { SafeDetailDto } from '../../../core/models/safe.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { SafesService } from '../../../core/treasury/safes.service';
import { formatMoney } from '../../partners/partner.util';

@Component({
  selector: 'app-add-edit-safe',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-safe.component.html',
  styleUrl: './add-edit-safe.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditSafeComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly safesApi = inject(SafesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly currencyLookup = inject(CurrencyLookupService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly currentBalance = signal<number | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    branchPublicId: ['', [Validators.required]],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    currencyPublicId: ['', [Validators.required]],
    openingBalance: [0, [Validators.min(0)]],
    isMain: [false],
    isActive: [true],
  });

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'safeForm.pageSubtitleCreate' : 'safeForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'safeForm.breadcrumbCreate' : 'safeForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('safeForm.noPermission'), 'add-edit-safe-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
      this.form.controls.code.disable({ emitEvent: false });
    } else {
      this.form.controls.openingBalance.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('safeForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('safeForm.activityOn')
      : this.i18n.translate('safeForm.activityOff');
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Treasury.Safe.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Treasury.Safe.Create')
      : this.auth.hasPermission('Treasury.Safe.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Treasury.Safe.Create')
      : this.auth.hasPermission('Treasury.Safe.View');
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected currencyLabel(c: CodeLookupItem): string {
    const name = this.lang() === 'en' ? c.nameEn : c.nameAr;
    return c.code ? `${name} (${c.code})` : name;
  }

  protected selectedCurrencyCode(): string {
    const pid = this.form.controls.currencyPublicId.value;
    const c = this.currencies().find((x) => x.publicId === pid);
    return c?.code ?? '';
  }

  protected currentBalanceDisplay(): string {
    const v = this.currentBalance();
    if (v === null) {
      return '—';
    }
    return formatMoney(v, this.lang());
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/treasury/safes');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const branchPublicId = raw.branchPublicId.trim();
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();
    const currencyPublicId = raw.currencyPublicId.trim();

    this.saving.set(true);
    if (this.isCreate()) {
      this.safesApi
        .create({
          branchPublicId,
          nameAr,
          nameEn,
          currencyPublicId,
          openingBalance: Number(raw.openingBalance) || 0,
          isMain: raw.isMain,
        })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/treasury/safes', newId, 'edit'], { replaceUrl: true });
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
    this.safesApi
      .update(pid, {
        nameAr,
        nameEn,
        branchPublicId,
        currencyPublicId,
        isMain: raw.isMain,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('safeForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);    forkJoin({
      branches: this.branchLookup.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
      currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
    })
      .pipe(finalize(() => this.catalogLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ branches, currencies }) => {
          this.branches.set(branches);
          this.currencies.set(currencies);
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
    this.safesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: SafeDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.controls.openingBalance.enable({ emitEvent: false });
    this.form.patchValue({
      branchPublicId: normalizeGuidString(d.branchPublicId) || d.branchPublicId,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      currencyPublicId: normalizeGuidString(d.currencyPublicId) || d.currencyPublicId,
      openingBalance: d.openingBalance,
      isMain: d.isMain,
      isActive: d.isActive,
    });
    this.form.controls.openingBalance.disable({ emitEvent: false });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.currentBalance.set(d.currentBalance);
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
        return this.i18n.translate('safeForm.errorForbidden');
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
