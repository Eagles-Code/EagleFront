import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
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
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountChartRowDto, AccountLookupDto } from '../../../core/models/account.model';
import type { ExpenseCategoryDetailDto } from '../../../core/models/expense-category.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  EXPENSE_CATEGORY_PERMISSIONS,
  authHasExpenseCategoryPermission,
} from '../../../core/treasury/expense-categories-permissions';
import { ExpenseCategoriesService } from '../../../core/treasury/expense-categories.service';
import {
  accountDisplayName,
  accountLookupLabel,
} from '../../accounts/account-tree.util';
import {
  filterExpensePostingAccounts,
  findChartRowForLookup,
  findExpenseParentAccountIds,
} from '../expense-account-lookup.util';
import { resolveExpenseCategoryFormError } from '../expense-category.util';

@Component({
  selector: 'app-add-edit-expense-category',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-expense-category.component.html',
  styleUrl: './add-edit-expense-category.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditExpenseCategoryComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly categoriesApi = inject(ExpenseCategoriesService);
  private readonly accountsApi = inject(AccountsService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly chart = signal<AccountChartRowDto[]>([]);
  protected readonly expenseAccounts = signal<AccountLookupDto[]>([]);
  protected readonly accountSearch = signal('');
  protected readonly accountPickerOpen = signal(false);
  /** Mirrors `defaultExpenseAccountPublicId` for OnPush — `computed()` does not track form control values. */
  protected readonly linkedAccountPublicId = signal('');

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    defaultExpenseAccountPublicId: ['', [Validators.required]],
    isActive: [true],
  });

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'expenseCategoryForm.pageSubtitleCreate' : 'expenseCategoryForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'expenseCategoryForm.breadcrumbCreate' : 'expenseCategoryForm.breadcrumbEdit',
  );

  protected readonly filteredAccounts = computed(() => {
    const q = this.accountSearch().trim().toLowerCase();
    const list = this.expenseAccounts();
    if (!q) {
      return list;
    }
    return list.filter((a) => {
      const label = accountLookupLabel(a, this.lang()).toLowerCase();
      return label.includes(q) || a.code.toLowerCase().includes(q);
    });
  });

  protected readonly selectedAccount = computed(() => {
    const pid = this.linkedAccountPublicId().trim();
    if (!pid) {
      return null;
    }
    const norm = normalizeGuidString(pid) || pid;
    return (
      this.expenseAccounts().find((a) => (normalizeGuidString(a.publicId) || a.publicId) === norm) ?? null
    );
  });

  protected readonly expenseParentHint = computed(() => {
    const chart = this.chart();
    const parentIds = findExpenseParentAccountIds(chart);
    if (!parentIds.length) {
      return this.i18n.translate('expenseCategoryForm.expenseParentFallback');
    }
    const names = parentIds
      .map((id) => findChartRowForLookup(id, chart))
      .filter((r): r is AccountChartRowDto => Boolean(r))
      .map((r) => accountDisplayName(r, this.lang()));
    return this.i18n.translate('expenseCategoryForm.expenseParentHint', {
      parents: names.join(this.i18n.lang() === 'ar' ? '، ' : ', '),
    });
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('expenseCategoryForm.noPermission'), 'add-edit-expense-category-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
      this.form.controls.code.disable({ emitEvent: false });
      this.accountPickerOpen.set(true);
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('expenseCategoryForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('expenseCategoryForm.activityOn')
      : this.i18n.translate('expenseCategoryForm.activityOff');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasExpenseCategoryPermission(this.auth, EXPENSE_CATEGORY_PERMISSIONS.create)
      : authHasExpenseCategoryPermission(this.auth, EXPENSE_CATEGORY_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasExpenseCategoryPermission(this.auth, EXPENSE_CATEGORY_PERMISSIONS.create)
      : authHasExpenseCategoryPermission(this.auth, EXPENSE_CATEGORY_PERMISSIONS.view);
  }

  protected accountLabel(a: AccountLookupDto): string {
    return accountLookupLabel(a, this.lang());
  }

  protected accountHierarchyPath(publicId: string): string {
    const chart = this.chart();
    const parts: string[] = [];
    let current = findChartRowForLookup(publicId, chart);
    const seen = new Set<string>();
    while (current && !seen.has(current.publicId)) {
      seen.add(current.publicId);
      parts.unshift(accountDisplayName(current, this.lang()));
      const parentId = current.parentAccountPublicId;
      current = parentId ? findChartRowForLookup(parentId, chart) : undefined;
    }
    return parts.join(this.i18n.lang() === 'ar' ? ' › ' : ' > ');
  }

  protected selectAccount(a: AccountLookupDto): void {
    const id = normalizeGuidString(a.publicId) || a.publicId;
    this.linkedAccountPublicId.set(id);
    this.form.controls.defaultExpenseAccountPublicId.setValue(id);
    this.form.controls.defaultExpenseAccountPublicId.markAsDirty();
    this.form.controls.defaultExpenseAccountPublicId.markAsTouched();
    this.accountPickerOpen.set(false);
    this.accountSearch.set('');
  }

  protected clearAccount(): void {
    this.linkedAccountPublicId.set('');
    this.form.controls.defaultExpenseAccountPublicId.setValue('');
    this.form.controls.defaultExpenseAccountPublicId.markAsDirty();
    this.form.controls.defaultExpenseAccountPublicId.markAsTouched();
    this.accountPickerOpen.set(true);
    this.accountSearch.set('');
  }

  protected onAccountSearch(value: string): void {
    this.accountSearch.set(value);
    if (!this.accountPickerOpen()) {
      this.accountPickerOpen.set(true);
    }
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/treasury/expense-categories');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      if (!this.form.controls.defaultExpenseAccountPublicId.value.trim()) {
        this.accountPickerOpen.set(true);
      }
      return;
    }
    const raw = this.form.getRawValue();
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();
    const defaultExpenseAccountPublicId = raw.defaultExpenseAccountPublicId.trim() || null;

    this.saving.set(true);
    if (this.isCreate()) {
      this.categoriesApi
        .create({ nameAr, nameEn, defaultExpenseAccountPublicId })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/treasury/expense-categories', newId, 'edit'], {
              replaceUrl: true,
            });
          },
          error: (err: unknown) => this.error.set(resolveExpenseCategoryFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.categoriesApi
      .update(pid, {
        nameAr,
        nameEn,
        defaultExpenseAccountPublicId,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('expenseCategoryForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(resolveExpenseCategoryFormError(err, this.i18n)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);    forkJoin({
      chart: this.accountsApi.getChart(false).pipe(catchError(() => of([] as AccountChartRowDto[]))),
      lookup: this.accountsApi.lookup(true, false).pipe(catchError(() => of([] as AccountLookupDto[]))),
    })
      .pipe(finalize(() => this.catalogLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ chart, lookup }) => {
          this.chart.set(chart);
          this.expenseAccounts.set(filterExpensePostingAccounts(chart, lookup));
          if (!this.isCreate() && this.publicId() && this.canAccessPage()) {
            this.loadDetail(this.publicId()!);
          }
        },
        error: (err: unknown) => this.error.set(resolveExpenseCategoryFormError(err, this.i18n)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.canAccessPage()) {
      return;
    }
    this.detailLoading.set(true);
    this.categoriesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(resolveExpenseCategoryFormError(err, this.i18n)),
      });
  }

  private patchFromDetail(d: ExpenseCategoryDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    const accountId = normalizeGuidString(d.defaultExpenseAccountPublicId ?? '') || d.defaultExpenseAccountPublicId || '';
    this.linkedAccountPublicId.set(accountId);
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      defaultExpenseAccountPublicId: accountId,
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.accountPickerOpen.set(!accountId);
  }
}
