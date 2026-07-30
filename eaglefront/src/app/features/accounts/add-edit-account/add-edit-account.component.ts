import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, finalize, of, startWith } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountChartRowDto, AccountDetailDto, AccountLookupDto, AccountType } from '../../../core/models/account.model';
import { ACCOUNT_TYPES } from '../../../core/models/account.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import { accountFormValidators } from '../account-form.validators';
import { accountsAppPath } from '../accounts.routes';
import {
  accountDisplayName,
  accountHasChildren,
  accountLookupLabel,
  collectAccountDescendantIds,
  findAccountByPublicId,
} from '../account-tree.util';

@Component({
  selector: 'app-add-edit-account',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-account.component.html',
  styleUrl: './add-edit-account.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditAccountComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly accountsApi = inject(AccountsService);
  private readonly currencyLookup = inject(CurrencyLookupService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly accountTypeOptions = ACCOUNT_TYPES;

  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly catalogLoading = signal(true);
  protected readonly saving = signal(false);
  protected readonly nextCodeLoading = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly parentLookup = signal<AccountLookupDto[]>([]);
  protected readonly chartItems = signal<AccountChartRowDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly suggestedCode = signal('');
  protected readonly initialCurrencyId = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group(
    {
      code: [{ value: '', disabled: true }],
      parentAccountPublicId: [''],
      nameAr: ['', arabicNameValidators()],
      nameEn: ['', englishNameValidators()],
      accountType: [1 as AccountType, Validators.required],
      currencyPublicId: [''],
      nature: [1, Validators.required],
      isLeaf: [true],
      allowPosting: [true],
      isControlAccount: [false],
      isActive: [true],
    },
    { validators: accountFormValidators },
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'accountForm.breadcrumbCreate' : 'accountForm.breadcrumbEdit',
  );

  protected readonly formReady = computed(() => this.form.valid && !this.saving());

  protected readonly accountTypeLocked = computed(() => {
    const parentId = this.form.controls.parentAccountPublicId.value?.trim();
    return !!parentId;
  });

  protected readonly isLeafDisabled = computed(() => {
    const pid = this.publicId();
    return !this.isCreate() && !!pid && accountHasChildren(pid, this.chartItems());
  });

  protected readonly parentOptions = computed(() => {
    const lang = this.lang();
    const editingId = this.publicId();
    const blocked = editingId ? collectAccountDescendantIds(editingId, this.chartItems()) : new Set<string>();
    return this.parentLookup()
      .filter((p) => !p.isLeaf)
      .filter((p) => !editingId || !blocked.has(p.publicId))
      .map((p) => ({
        value: p.publicId,
        label: accountLookupLabel(p, lang),
      }));
  });

  protected readonly previewPath = computed(() => {
    const parentId = this.form.controls.parentAccountPublicId.value?.trim();
    const items = this.chartItems();
    const path: { code: string; label: string }[] = [];
    let current = parentId ? findAccountByPublicId(parentId, items) : null;
    const chain: AccountChartRowDto[] = [];
    while (current) {
      chain.unshift(current);
      current = current.parentAccountPublicId
        ? findAccountByPublicId(current.parentAccountPublicId, items)
        : undefined;
    }
    for (const row of chain) {
      path.push({ code: row.code, label: accountDisplayName(row, this.lang()) });
    }
    return path;
  });

  protected readonly previewNewLabel = computed(() => {
    const ar = this.form.controls.nameAr.value.trim();
    const en = this.form.controls.nameEn.value.trim();
    const code = this.suggestedCode();
    const name =
      this.lang() === 'ar'
        ? ar || en || this.i18n.translate('accountForm.previewNewPlaceholder')
        : en || ar || this.i18n.translate('accountForm.previewNewPlaceholder');
    return code ? `${code} — ${name}` : name;
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('accountForm.noPermission'), 'add-edit-account-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    const qp = this.route.snapshot.queryParamMap;
    const parentFromQuery = qp.get('parent')?.trim() ?? '';
    const isLeafFromQuery = qp.get('isLeaf') !== '0';

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail(parentFromQuery, isLeafFromQuery);

    this.form.controls.parentAccountPublicId.valueChanges
      .pipe(startWith(''), debounceTime(200), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.onParentOrCategoryChange());

    this.form.controls.isLeaf.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.onParentOrCategoryChange());

    this.form.controls.isLeaf.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((isLeaf) => {
      if (!isLeaf) {
        this.form.patchValue({ allowPosting: false, isControlAccount: true }, { emitEvent: false });
      } else {
        this.form.patchValue({ allowPosting: true }, { emitEvent: false });
      }
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.Account.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Accounting.Account.Create')
      : this.auth.hasPermission('Accounting.Account.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Accounting.Account.Create')
      : this.auth.hasPermission('Accounting.Account.View');
  }

  protected accountTypeLabel(type: number): string {
    return this.i18n.translate(`accountForm.accountType.${type}`);
  }

  protected currencyLabel(c: CodeLookupItem): string {
    const name = this.lang() === 'ar' ? c.nameAr || c.nameEn : c.nameEn || c.nameAr;
    return c.code ? `${c.code} — ${name}` : name;
  }

  protected setCategory(isLeaf: boolean): void {
    this.form.patchValue({ isLeaf });
  }

  private loadCatalogsAndMaybeDetail(parentFromQuery: string, isLeafFromQuery: boolean): void {
    this.catalogLoading.set(true);
    this.accountsApi
      .lookup(false, true)
      .pipe(
        catchError(() => of([] as AccountLookupDto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (lookup) => {
          this.parentLookup.set(lookup);
          this.accountsApi
            .getChart(true)
            .pipe(
              catchError(() => of([] as AccountChartRowDto[])),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: (chart) => {
                this.chartItems.set(chart);
                this.currencyLookup
                  .getLookup()
                  .pipe(
                    catchError(() => of([] as CodeLookupItem[])),
                    finalize(() => this.catalogLoading.set(false)),
                  )
                  .subscribe({
                    next: (currencies) => {
                      this.currencies.set(currencies);
                      if (this.isCreate()) {
                        this.form.patchValue({
                          parentAccountPublicId: parentFromQuery,
                          isLeaf: isLeafFromQuery,
                        });
                        if (parentFromQuery) {
                          this.inheritAccountTypeFromParent(parentFromQuery);
                        } else {
                          this.form.patchValue({ isLeaf: false, allowPosting: false }, { emitEvent: true });
                        }
                        this.refreshNextCode();
                      }
                    },
                  });
              },
            });
        },
        error: () => this.catalogLoading.set(false),
      });

    const pid = this.publicId();
    if (!this.isCreate() && pid && this.hasViewPermission()) {
      this.loadDetail(pid);
    }
  }

  private loadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.accountsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: AccountDetailDto): void {
    this.initialCurrencyId.set(d.currencyPublicId);
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      parentAccountPublicId: d.parentAccountPublicId ?? '',
      accountType: d.accountType,
      currencyPublicId: d.currencyPublicId ?? '',
      nature: d.nature,
      isLeaf: d.isLeaf,
      allowPosting: d.allowPosting,
      isControlAccount: d.isControlAccount,
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.suggestedCode.set(d.code);
    if (this.isLeafDisabled()) {
      this.form.controls.isLeaf.disable({ emitEvent: false });
    }
  }

  private onParentOrCategoryChange(): void {
    const parentId = this.form.controls.parentAccountPublicId.value?.trim();
    if (parentId) {
      this.inheritAccountTypeFromParent(parentId);
    } else if (this.isCreate()) {
      this.form.patchValue({ isLeaf: false, allowPosting: false }, { emitEvent: false });
    }
    this.refreshNextCode();
  }

  private inheritAccountTypeFromParent(parentId: string): void {
    const parent =
      findAccountByPublicId(parentId, this.chartItems()) ??
      this.parentLookup().find((p) => p.publicId === parentId);
    if (parent && 'accountType' in parent) {
      this.form.patchValue({ accountType: (parent as AccountChartRowDto).accountType }, { emitEvent: false });
    }
  }

  private refreshNextCode(): void {
    if (!this.isCreate()) {
      return;
    }
    const parentId = this.form.controls.parentAccountPublicId.value?.trim() || null;
    const isLeaf = this.form.controls.isLeaf.value;
    this.nextCodeLoading.set(true);
    this.accountsApi
      .getNextCode(isLeaf, parentId)
      .pipe(
        finalize(() => this.nextCodeLoading.set(false)),
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (dto) => {
          const code = dto?.suggestedCode ?? '';
          this.suggestedCode.set(code);
          this.form.controls.code.enable({ emitEvent: false });
          this.form.patchValue({ code });
          this.form.controls.code.disable({ emitEvent: false });
        },
      });
  }

  protected cancel(): void {
    const pid = this.publicId();
    if (pid && !this.isCreate()) {
      void this.router.navigateByUrl(accountsAppPath(pid));
      return;
    }
    void this.router.navigateByUrl(accountsAppPath());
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
    const parentId = raw.parentAccountPublicId?.trim() || null;
    const currencyId = raw.currencyPublicId?.trim() || null;
    const initialCurrency = this.initialCurrencyId();

    this.saving.set(true);
    const donePipe = finalize(() => this.saving.set(false));

    if (this.isCreate()) {
      this.accountsApi
        .create({
          parentAccountPublicId: parentId,
          nameAr: raw.nameAr.trim(),
          nameEn: raw.nameEn.trim(),
          accountType: raw.accountType,
          nature: raw.nature as 1 | 2,
          isLeaf: raw.isLeaf,
          allowPosting: raw.allowPosting,
          isControlAccount: raw.isControlAccount,
          currencyPublicId: currencyId,
        })
        .pipe(donePipe, takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (id) => void this.router.navigateByUrl(accountsAppPath(String(id))),
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
    } else {
      const clearCurrency = !!initialCurrency && !currencyId;
      this.accountsApi
        .update(this.publicId()!, {
          nameAr: raw.nameAr.trim(),
          nameEn: raw.nameEn.trim(),
          accountType: raw.accountType,
          nature: raw.nature as 1 | 2,
          isLeaf: raw.isLeaf,
          allowPosting: raw.allowPosting,
          isControlAccount: raw.isControlAccount,
          clearCurrency,
          currencyPublicId: currencyId,
          isActive: raw.isActive,
        })
        .pipe(donePipe, takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => void this.router.navigateByUrl(accountsAppPath(this.publicId()!)),
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
    }
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      const code = err.errors?.[0];
      if (typeof code === 'string') {
        const key = `accountForm.errors.${code.replace(/\./g, '_')}`;
        const translated = this.i18n.translate(key);
        if (translated !== key) {
          return translated;
        }
      }
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('accountForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
