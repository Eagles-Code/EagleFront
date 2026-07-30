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
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { FiscalYearsService } from '../../../core/accounting/fiscal-years.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { FiscalYearDetailDto } from '../../../core/models/fiscal-year.model';
import { isTwelveMonthFiscalSpan, suggestFiscalYearEndDate } from '../fiscal-year.utils';

function fiscalYearFormValidators(group: AbstractControl): ValidationErrors | null {
  const start = group.get('startDate')?.value as string;
  const end = group.get('endDate')?.value as string;
  if (!start || !end) {
    return null;
  }
  if (end < start) {
    return { dateRange: true };
  }
  if (!isTwelveMonthFiscalSpan(start, end)) {
    return { mustSpanTwelveMonths: true };
  }
  return null;
}

@Component({
  selector: 'app-add-edit-fiscal-year',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-fiscal-year.component.html',
  styleUrl: './add-edit-fiscal-year.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditFiscalYearComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly fiscalApi = inject(FiscalYearsService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isClosed = signal(false);

  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group(
    {
      code: [{ value: '', disabled: true }],
      nameAr: ['', arabicNameValidators()],
      nameEn: ['', englishNameValidators()],
      startDate: ['', [Validators.required]],
      endDate: ['', [Validators.required]],
    },
    { validators: fiscalYearFormValidators },
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'fiscalYearForm.breadcrumbCreate' : 'fiscalYearForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fiscalYearForm.noPermission'), 'add-edit-fiscal-year-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
      this.loadDetail(this.publicId()!);
    }

    this.form.controls.startDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((start) => {
        if (!this.isCreate() || this.datesDisabled() || !start) {
          return;
        }
        const suggested = suggestFiscalYearEndDate(start);
        if (suggested) {
          this.form.controls.endDate.setValue(suggested, { emitEvent: true });
        }
      });
  }

  protected onStartDateInput(value: string): void {
    if (!this.isCreate() || this.datesDisabled()) {
      return;
    }
    const suggested = suggestFiscalYearEndDate(value);
    if (suggested) {
      this.form.controls.endDate.setValue(suggested);
    }
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.FiscalYear.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Accounting.FiscalYear.Create')
      : this.auth.hasPermission('Accounting.FiscalYear.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Accounting.FiscalYear.Create')
      : this.auth.hasPermission('Accounting.FiscalYear.View');
  }

  protected datesDisabled(): boolean {
    return !this.isCreate() && this.isClosed();
  }

  private loadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.fiscalApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: FiscalYearDetailDto): void {
    this.isClosed.set(d.isClosed);
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      startDate: d.startDate,
      endDate: d.endDate,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    if (d.isClosed) {
      this.form.controls.startDate.disable({ emitEvent: false });
      this.form.controls.endDate.disable({ emitEvent: false });
    }
  }

  protected cancel(): void {
    const pid = this.publicId();
    if (pid && !this.isCreate()) {
      void this.router.navigate(['/app/fiscal-years', pid]);
      return;
    }
    void this.router.navigateByUrl('/app/fiscal-years');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const payload = {
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      startDate: raw.startDate,
      endDate: raw.endDate,
    };

    this.saving.set(true);
    if (this.isCreate()) {
      this.fiscalApi
        .create(payload)
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/fiscal-years', newId], { replaceUrl: true });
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
    this.fiscalApi
      .update(pid, payload)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('fiscalYearForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      const codeMsg = this.mapBusinessCode(err.message);
      if (codeMsg) {
        return codeMsg;
      }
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
        return this.i18n.translate('fiscalYearForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private mapBusinessCode(message: string | null): string | null {
    if (!message) {
      return null;
    }
    if (message.includes('Overlapping')) {
      return this.i18n.translate('fiscalYearForm.errors.overlapping');
    }
    if (message.includes('InvalidRange')) {
      return this.i18n.translate('fiscalYearForm.errors.invalidRange');
    }
    if (message.includes('Closed')) {
      return this.i18n.translate('fiscalYearForm.errors.closed');
    }
    if (message.includes('MustSpanTwelveMonths')) {
      return this.i18n.translate('fiscalYearForm.errors.mustSpanTwelveMonths');
    }
    if (message.includes('NoActiveFiscalYear')) {
      return this.i18n.translate('fiscalYearForm.errors.noActiveFiscalYear');
    }
    return null;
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
