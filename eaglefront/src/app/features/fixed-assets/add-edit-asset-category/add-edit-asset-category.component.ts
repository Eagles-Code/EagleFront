import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldComponent } from '../../../core/forms/form-field.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { AssetCategoriesService } from '../../../core/fixed-assets/asset-categories.service';
import { DepreciationMethod, type DepreciationMethodValue } from '../../../core/fixed-assets/asset-category.model';
import {
  authHasFixedAssetsCategoryCreatePermission,
  authHasFixedAssetsCategoryEditPermission,
  authHasFixedAssetsCategoryViewPermission,
} from '../../../core/fixed-assets/fixed-assets-permissions';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountLookupDto } from '../../../core/models/account.model';
import { accountLookupLabel } from '../../accounts/account-tree.util';

type AccountFieldKey =
  | 'assetAccountPublicId'
  | 'accumulatedDepreciationAccountPublicId'
  | 'depreciationExpenseAccountPublicId';

interface AccountFieldConfig {
  key: AccountFieldKey;
  labelKey: string;
  inputId: string;
}

@Component({
  selector: 'app-add-edit-asset-category',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldComponent, RouterLink],
  templateUrl: './add-edit-asset-category.component.html',
  styleUrl: './add-edit-asset-category.component.scss',
})
export class AddEditAssetCategoryComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(AssetCategoriesService);
  private readonly accountsApi = inject(AccountsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly DepreciationMethod = DepreciationMethod;
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);  protected readonly accounts = signal<AccountLookupDto[]>([]);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly activeAccountPicker = signal<AccountFieldKey | null>(null);
  protected readonly accountSearch = signal('');

  protected readonly accountFields: readonly AccountFieldConfig[] = [
    {
      key: 'assetAccountPublicId',
      labelKey: 'fixedAssets.categoryForm.fieldAssetAccount',
      inputId: 'cat-asset-acct',
    },
    {
      key: 'accumulatedDepreciationAccountPublicId',
      labelKey: 'fixedAssets.categoryForm.fieldAccumulatedAccount',
      inputId: 'cat-acc-dep',
    },
    {
      key: 'depreciationExpenseAccountPublicId',
      labelKey: 'fixedAssets.categoryForm.fieldExpenseAccount',
      inputId: 'cat-exp-acct',
    },
  ];

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'fixedAssets.categoryForm.pageTitleCreate' : 'fixedAssets.categoryForm.pageTitleEdit',
  );

  protected readonly filteredAccounts = computed(() => {
    const q = this.accountSearch().trim().toLowerCase();
    const list = this.accounts();
    if (!q) return list;
    return list.filter((account) => this.accountMatchesSearch(account, q));
  });

  protected readonly form = this.fb.nonNullable.group({
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    depreciationMethod: [DepreciationMethod.StraightLine as DepreciationMethodValue, Validators.required],
    defaultUsefulLifeMonths: [60, [Validators.required, Validators.min(1)]],
    assetAccountPublicId: ['', Validators.required],
    accumulatedDepreciationAccountPublicId: ['', Validators.required],
    depreciationExpenseAccountPublicId: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'add-edit-asset-category-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    this.accountsApi
      .lookup(true, false)
      .pipe(catchError(() => of([] as AccountLookupDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.accounts.set(list));

    if (!this.isCreate() && pid) this.loadDetail(pid);
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasFixedAssetsCategoryCreatePermission(this.auth)
      : authHasFixedAssetsCategoryEditPermission(this.auth);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasFixedAssetsCategoryCreatePermission(this.auth)
      : authHasFixedAssetsCategoryViewPermission(this.auth);
  }

  protected accountLabel(a: AccountLookupDto): string {
    return accountLookupLabel(a, this.i18n.lang());
  }

  protected isAccountPickerOpen(key: AccountFieldKey): boolean {
    return this.activeAccountPicker() === key;
  }

  protected selectedAccount(key: AccountFieldKey): AccountLookupDto | null {
    const id = this.form.controls[key].value.trim();
    if (!id) return null;
    return this.accounts().find((a) => a.publicId === id) ?? null;
  }

  protected openAccountPicker(key: AccountFieldKey): void {
    if (this.activeAccountPicker() !== key) {
      this.accountSearch.set('');
    }
    this.activeAccountPicker.set(key);
  }

  protected onAccountSearch(value: string): void {
    this.accountSearch.set(value);
    if (!this.activeAccountPicker()) {
      this.activeAccountPicker.set('assetAccountPublicId');
    }
  }

  protected selectAccount(key: AccountFieldKey, account: AccountLookupDto): void {
    this.form.controls[key].setValue(account.publicId);
    this.form.controls[key].markAsDirty();
    this.form.controls[key].markAsTouched();
    this.activeAccountPicker.set(null);
    this.accountSearch.set('');
  }

  protected clearAccount(key: AccountFieldKey): void {
    this.form.controls[key].setValue('');
    this.form.controls[key].markAsDirty();
    this.form.controls[key].markAsTouched();
    this.openAccountPicker(key);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/fixed-assets/categories');
  }

  protected save(): void {
    if (!this.hasSavePermission() || this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      this.openFirstInvalidAccountPicker();
      return;
    }
    const raw = this.form.getRawValue();
    const payload = {
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      depreciationMethod: raw.depreciationMethod,
      defaultUsefulLifeMonths: raw.defaultUsefulLifeMonths,
      assetAccountPublicId: raw.assetAccountPublicId,
      accumulatedDepreciationAccountPublicId: raw.accumulatedDepreciationAccountPublicId,
      depreciationExpenseAccountPublicId: raw.depreciationExpenseAccountPublicId,
    };
    this.saving.set(true);    const done = finalize(() => this.saving.set(false));
    const onDone = {
      next: () => void this.router.navigateByUrl('/app/fixed-assets/categories'),
      error: (err: unknown) => this.error.set(this.resolveError(err)),
    };
    if (this.isCreate()) {
      this.api.create(payload).pipe(done, takeUntilDestroyed(this.destroyRef)).subscribe(onDone);
    } else {
      this.api.update(this.publicId()!, payload).pipe(done, takeUntilDestroyed(this.destroyRef)).subscribe(onDone);
    }
  }

  private accountMatchesSearch(account: AccountLookupDto, query: string): boolean {
    const label = accountLookupLabel(account, this.i18n.lang()).toLowerCase();
    const nameAr = (account.nameAr ?? '').toLowerCase();
    const nameEn = (account.nameEn ?? '').toLowerCase();
    const code = (account.code ?? '').toLowerCase();
    return label.includes(query) || nameAr.includes(query) || nameEn.includes(query) || code.includes(query);
  }

  private openFirstInvalidAccountPicker(): void {
    for (const field of this.accountFields) {
      const control = this.form.controls[field.key];
      if (control.invalid) {
        this.openAccountPicker(field.key);
        return;
      }
    }
  }

  private loadDetail(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.form.patchValue({
            nameAr: d.nameAr,
            nameEn: d.nameEn,
            depreciationMethod:
              typeof d.depreciationMethod === 'number'
                ? (d.depreciationMethod as DepreciationMethodValue)
                : DepreciationMethod.StraightLine,
            defaultUsefulLifeMonths: d.defaultUsefulLifeMonths,
            assetAccountPublicId: d.assetAccountPublicId,
            accumulatedDepreciationAccountPublicId: d.accumulatedDepreciationAccountPublicId,
            depreciationExpenseAccountPublicId: d.depreciationExpenseAccountPublicId,
          });
          this.activeAccountPicker.set(null);
          this.accountSearch.set('');
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) return err.message;
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('fixedAssets.common.noPermission');
    }
    return this.i18n.translate('fixedAssets.common.actionError');
  }
}
