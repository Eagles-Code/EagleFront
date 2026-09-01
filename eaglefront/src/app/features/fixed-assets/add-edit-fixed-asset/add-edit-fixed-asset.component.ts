import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { resolveApiError } from '../../../core/api/resolve-api-error.util';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldComponent } from '../../../core/forms/form-field.component';
import { entityNameValidators } from '../../../core/forms/entity-name.validators';
import { AssetCategoriesService } from '../../../core/fixed-assets/asset-categories.service';
import {
  DepreciationMethod,
  type AssetCategoryDetailDto,
  type DepreciationMethodValue,
} from '../../../core/fixed-assets/asset-category.model';
import type { AssetCategoryLookupDto } from '../../../core/fixed-assets/asset-category.model';
import type { FixedAssetDetailDto } from '../../../core/fixed-assets/fixed-asset.model';
import {
  authHasFixedAssetsAssetCreatePermission,
  authHasFixedAssetsAssetEditPermission,
  authHasFixedAssetsAssetViewPermission,
} from '../../../core/fixed-assets/fixed-assets-permissions';
import { FixedAssetsService } from '../../../core/fixed-assets/fixed-assets.service';
import { BranchesService } from '../../../core/branches/branches.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../core/models/branch.model';
import type { AccountLookupDto } from '../../../core/models/account.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import { assetCategoryLookupLabel, usefulLifeYearsFromMonths } from '../fixed-assets.util';

type EntryMode = 'manual' | 'invoice';

interface LinkedAccountLabels {
  asset: string;
  expense: string;
  accumulated: string;
}

@Component({
  selector: 'app-add-edit-fixed-asset',
  standalone: true,
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldComponent,
    AppDateInputComponent,
  ],
  templateUrl: './add-edit-fixed-asset.component.html',
  styleUrl: './add-edit-fixed-asset.component.scss',
})
export class AddEditFixedAssetComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly nameArFieldErrorKeys = {
    required: 'fixedAssets.assetForm.validation.nameArRequired',
    entityNameStartLetter: 'forms.validation.entityNameStartLetter',
    maxlength: 'forms.validation.maxLength',
  } as const;

  protected readonly nameEnFieldErrorKeys = {
    required: 'fixedAssets.assetForm.validation.nameEnRequired',
    entityNameStartLetter: 'forms.validation.entityNameStartLetter',
    maxlength: 'forms.validation.maxLength',
  } as const;

  protected readonly categoryFieldErrorKeys = {
    required: 'fixedAssets.assetForm.validation.categoryRequired',
  } as const;

  protected readonly branchFieldErrorKeys = {
    required: 'fixedAssets.assetForm.validation.branchRequired',
  } as const;

  protected readonly costCenterFieldErrorKeys = {
    required: 'fixedAssets.assetForm.validation.costCenterRequired',
  } as const;

  protected readonly acquisitionDateFieldErrorKeys = {
    required: 'fixedAssets.assetForm.validation.acquisitionDateRequired',
  } as const;

  protected readonly acquisitionCostFieldErrorKeys = {
    required: 'fixedAssets.assetForm.validation.acquisitionCostRequired',
    min: 'fixedAssets.assetForm.validation.acquisitionCostMin',
  } as const;

  protected readonly salvageValueFieldErrorKeys = {
    required: 'forms.validation.required',
    min: 'fixedAssets.assetForm.validation.salvageValueMin',
  } as const;

  protected readonly usefulLifeFieldErrorKeys = {
    required: 'forms.validation.required',
    min: 'fixedAssets.assetForm.validation.usefulLifeMin',
  } as const;
  protected readonly i18n = inject(I18nService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(FixedAssetsService);
  private readonly categoriesApi = inject(AssetCategoriesService);
  private readonly branchesApi = inject(BranchesService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly accountsApi = inject(AccountsService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly DepreciationMethod = DepreciationMethod;
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);  protected readonly entryMode = signal<EntryMode>('manual');
  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly categories = signal<AssetCategoryLookupDto[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly accounts = signal<AccountLookupDto[]>([]);
  protected readonly linkedAccounts = signal<LinkedAccountLabels | null>(null);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly rowVersion = signal<string | null>(null);

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'fixedAssets.assetForm.pageTitleCreate' : 'fixedAssets.assetForm.pageTitleEdit',
  );

  protected readonly currencySuffixLabel = computed(() => this.currencyFormat.defaultCurrencyLabel());

  protected readonly form = this.fb.nonNullable.group({
    nameAr: ['', entityNameValidators()],
    nameEn: ['', entityNameValidators()],
    branchPublicId: ['', Validators.required],
    assetCategoryPublicId: ['', Validators.required],
    costCenterPublicId: ['', Validators.required],
    acquisitionDate: ['', Validators.required],
    acquisitionCost: [null as number | null, [Validators.required, Validators.min(0.01)]],
    salvageValue: [0, [Validators.required, Validators.min(0)]],
    usefulLifeYears: [5, [Validators.required, Validators.min(1)]],
    depreciationMethod: [DepreciationMethod.StraightLine as DepreciationMethodValue],
    custodianEmployeePublicId: [''],
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'add-edit-fixed-asset-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);
    this.loadCatalogs();
    if (!this.isCreate() && pid) this.loadDetail(pid);

    this.form.controls.assetCategoryPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((categoryId) => this.onCategoryChange(categoryId));
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasFixedAssetsAssetCreatePermission(this.auth)
      : authHasFixedAssetsAssetEditPermission(this.auth);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasFixedAssetsAssetCreatePermission(this.auth)
      : authHasFixedAssetsAssetViewPermission(this.auth);
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected categoryLabel(c: AssetCategoryLookupDto): string {
    return assetCategoryLookupLabel(c, this.i18n.lang());
  }

  protected costCenterLabel(c: CostCenterLookupDto): string {
    return this.i18n.lang() === 'en' ? `${c.code} — ${c.nameEn}` : `${c.code} — ${c.nameAr}`;
  }

  protected employeeLabel(e: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? e.displayNameEn || e.displayNameAr : e.displayNameAr || e.displayNameEn;
  }

  protected setEntryMode(mode: EntryMode): void {
    this.entryMode.set(mode);
  }

  protected onBranchChange(branchId: string): void {
    this.form.patchValue({ custodianEmployeePublicId: '' });
    if (!branchId) {
      this.employees.set([]);
      return;
    }
    this.employeesApi
      .lookup(branchId)
      .pipe(catchError(() => of([] as EmployeeLookupItemDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.employees.set(list));
  }

  protected openPurchaseInvoices(): void {
    void this.router.navigate(['/app/purchases/invoices']);
  }

  protected cancel(): void {
    const pid = this.publicId();
    if (pid) void this.router.navigate(['/app/fixed-assets/register', pid]);
    else void this.router.navigateByUrl('/app/fixed-assets/register');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      this.error.set(this.i18n.translate('fixedAssets.assetForm.validationSummary'));
      return;
    }
    clearFormValidationReveal(this.showFieldErrors);
    const raw = this.form.getRawValue();
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();
    const acquisitionCost = Number(raw.acquisitionCost);
    const payload = {
      nameAr,
      nameEn,
      branchPublicId: raw.branchPublicId,
      costCenterPublicId: raw.costCenterPublicId,
      assetCategoryPublicId: raw.assetCategoryPublicId,
      acquisitionDate: raw.acquisitionDate,
      acquisitionCost,
      salvageValue: raw.salvageValue,
      usefulLifeMonths: Math.max(1, Math.round(raw.usefulLifeYears * 12)),
      depreciationMethod: raw.depreciationMethod,
      custodianEmployeePublicId: raw.custodianEmployeePublicId?.trim() || null,
      rowVersion: this.rowVersion(),
    };
    this.saving.set(true);    const done = finalize(() => this.saving.set(false));
    if (this.isCreate()) {
      this.api
        .create(payload)
        .pipe(done, takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (id) => void this.router.navigate(['/app/fixed-assets/register', id]),
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
    } else {
      this.api
        .update(this.publicId()!, payload)
        .pipe(done, takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => void this.router.navigate(['/app/fixed-assets/register', this.publicId()!]),
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
    }
  }

  private loadCatalogs(): void {
    forkJoin({
      branches: this.branchesApi.listPaged({ pageNumber: 1, pageSize: 200 }).pipe(catchError(() => of({ items: [] }))),
      categories: this.categoriesApi.lookup(false).pipe(catchError(() => of([] as AssetCategoryLookupDto[]))),
      costCenters: this.costCentersApi.lookup(false).pipe(catchError(() => of([] as CostCenterLookupDto[]))),
      accounts: this.accountsApi.lookup(true, false).pipe(catchError(() => of([] as AccountLookupDto[]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, categories, costCenters, accounts }) => {
        this.branches.set(branches.items ?? []);
        this.categories.set(categories);
        this.costCenters.set(costCenters);
        this.accounts.set(accounts);
        const defaultBranch = this.tokenStore.getBranchPublicId();
        if (this.isCreate() && defaultBranch) {
          this.form.patchValue({ branchPublicId: defaultBranch });
          this.onBranchChange(defaultBranch);
        }
        const categoryId = this.form.controls.assetCategoryPublicId.value;
        if (categoryId) this.onCategoryChange(categoryId);
      });
  }

  private loadDetail(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: FixedAssetDetailDto): void {
    this.rowVersion.set(d.rowVersion ?? null);
    const years = Number(usefulLifeYearsFromMonths(d.usefulLifeMonths));
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      branchPublicId: d.branchPublicId,
      assetCategoryPublicId: d.assetCategoryPublicId,
      costCenterPublicId: d.costCenterPublicId,
      acquisitionDate: d.acquisitionDate,
      acquisitionCost: d.acquisitionCost,
      salvageValue: d.salvageValue,
      usefulLifeYears: Number.isFinite(years) ? years : 5,
      depreciationMethod: this.parseDepreciationMethod(d.depreciationMethod),
      custodianEmployeePublicId: d.custodianEmployeePublicId ?? '',
    });
    this.onBranchChange(d.branchPublicId);
    this.onCategoryChange(d.assetCategoryPublicId);
  }

  private onCategoryChange(categoryId: string): void {
    if (!categoryId) {
      this.linkedAccounts.set(null);
      return;
    }
    this.categoriesApi
      .getByPublicId(categoryId)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((detail) => {
        if (!detail) {
          this.linkedAccounts.set(null);
          return;
        }
        this.applyCategoryDefaults(detail);
        this.linkedAccounts.set({
          asset: this.accountLabel(detail.assetAccountPublicId),
          expense: this.accountLabel(detail.depreciationExpenseAccountPublicId),
          accumulated: this.accountLabel(detail.accumulatedDepreciationAccountPublicId),
        });
      });
  }

  private applyCategoryDefaults(detail: AssetCategoryDetailDto): void {
    if (this.isCreate()) {
      this.form.patchValue({
        depreciationMethod: this.parseDepreciationMethod(detail.depreciationMethod),
        usefulLifeYears: Math.max(1, Math.round(detail.defaultUsefulLifeMonths / 12)),
      });
    }
  }

  private accountLabel(publicId: string): string {
    const empty = this.i18n.translate('fixedAssets.assetForm.linkedAccountsEmpty');
    if (!publicId?.trim()) return empty;
    const account = this.accounts().find((a) => a.publicId === publicId);
    if (!account) return empty;
    const name = this.i18n.lang() === 'en' ? account.nameEn || account.nameAr : account.nameAr || account.nameEn;
    return `${account.code} — ${name}`;
  }

  private parseDepreciationMethod(raw: DepreciationMethodValue | string): DepreciationMethodValue {
    const value = String(raw);
    if (value === 'DecliningBalance' || value === '2') {
      return DepreciationMethod.DecliningBalance;
    }
    return DepreciationMethod.StraightLine;
  }

  private resolveError(err: unknown): string {
    return resolveApiError(err, this.i18n, {
      forbiddenKey: 'fixedAssets.common.noPermission',
      fallbackKey: 'fixedAssets.common.actionError',
    });
  }
}
