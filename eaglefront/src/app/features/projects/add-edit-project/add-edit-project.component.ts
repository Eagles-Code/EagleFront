import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import type { Observable } from 'rxjs';
import {catchError, finalize, map, switchMap, tap, startWith } from 'rxjs/operators';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { entityNameValidators } from '../../../core/forms/entity-name.validators';
import { EmployeesService } from '../../../core/hr/employees.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { PartnersService } from '../../../core/partners/partners.service';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { EmployeeDetailDto, EmployeeLookupItemDto } from '../../../core/models/employee.model';
import type { PartnerLookupItem } from '../../../core/models/partner.model';
import type { ProjectDetailDto, ProjectBillingMethodValue } from '../../../core/models/project.model';
import { ProjectBillingMethod } from '../../../core/models/project.model';
import {
  PROJECT_PERMISSIONS,
  authHasProjectPermission,
} from '../../../core/projects/project-permissions';
import { ProjectsService } from '../../../core/projects/projects.service';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { resolveProjectFormError } from '../project.util';

@Component({
  selector: 'app-add-edit-project',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent, RouterLink,
    AppDateInputComponent,
  ],
  templateUrl: './add-edit-project.component.html',
  styleUrl: './add-edit-project.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditProjectComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly partnersApi = inject(PartnersService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly costCentersApi = inject(CostCentersService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly billingMethods = [
    { value: ProjectBillingMethod.FixedPrice, labelKey: 'projectForm.billingFixedPrice' },
    { value: ProjectBillingMethod.TimeAndMaterial, labelKey: 'projectForm.billingTimeAndMaterial' },
    { value: ProjectBillingMethod.Milestone, labelKey: 'projectForm.billingMilestone' },
    {
      value: ProjectBillingMethod.PercentageOfCompletion,
      labelKey: 'projectForm.billingPercentageOfCompletion',
    },
  ] as const;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly clients = signal<PartnerLookupItem[]>([]);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly defaultCurrency = signal<CodeLookupItem | null>(null);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', entityNameValidators()],
    nameEn: ['', entityNameValidators()],
    description: [''],
    plannedStartDate: [''],
    plannedEndDate: [''],
    costCenterAnnualBudget: [0, [Validators.min(0)]],
    contractValue: [0, [Validators.required, Validators.min(0)]],
    branchPublicId: ['', Validators.required],
    clientPartnerPublicId: ['', Validators.required],
    projectManagerEmployeePublicId: ['', Validators.required],
    currencyPublicId: ['', Validators.required],
    billingMethod: [ProjectBillingMethod.FixedPrice as ProjectBillingMethodValue, Validators.required],
    parentCostCenterPublicId: [''],
    actualStartDate: [''],
    actualEndDate: [''],
    completionPercentage: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
  });

  protected readonly actualStartDateValue = toSignal(
    this.form.controls.actualStartDate.valueChanges.pipe(startWith(this.form.controls.actualStartDate.value)),
    { initialValue: this.form.controls.actualStartDate.value },
  );

  protected readonly plannedStartDateValue = toSignal(
    this.form.controls.plannedStartDate.valueChanges.pipe(startWith(this.form.controls.plannedStartDate.value)),
    { initialValue: this.form.controls.plannedStartDate.value },
  );

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'projectForm.pageTitleCreate' : 'projectForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'projectForm.pageSubtitleCreate' : 'projectForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'projectForm.breadcrumbCreate' : 'projectForm.breadcrumbEdit',
  );

  protected readonly currencyPrefix = computed(() => {
    const fromDefault = this.defaultCurrency()?.code?.trim();
    if (fromDefault) {
      return fromDefault.toUpperCase();
    }
    const code = this.reportCurrency.defaultCurrencyCode()?.trim();
    return code ? code.toUpperCase() : '—';
  });

  protected readonly defaultCurrencyDisplay = computed(() => {
    const c = this.defaultCurrency();
    if (c) {
      return `${this.currencyLabel(c)} (${c.code.trim().toUpperCase()})`;
    }
    const code = this.reportCurrency.defaultCurrencyCode();
    return code ? code.toUpperCase() : '—';
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('projectForm.noPermission'), 'add-edit-project-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.code.disable({ emitEvent: false });
      this.form.controls.actualStartDate.disable({ emitEvent: false });
      this.form.controls.actualEndDate.disable({ emitEvent: false });
      this.form.controls.completionPercentage.disable({ emitEvent: false });
    }

    this.form.controls.costCenterAnnualBudget.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((budget) => {
        if (!this.isCreate()) {
          return;
        }
        const contract = this.form.controls.contractValue;
        if (contract.dirty) {
          return;
        }
        contract.setValue(budget ?? 0, { emitEvent: false });
      });

    this.form.controls.branchPublicId.valueChanges
      .pipe(
        tap((branchId) => {
          if (!branchId.trim()) {
            this.employees.set([]);
          }
          this.form.controls.projectManagerEmployeePublicId.setValue('', { emitEvent: false });
        }),
        switchMap((branchId) => {
          const id = branchId.trim();
          if (!id) {
            return of([] as EmployeeLookupItemDto[]);
          }
          return this.employeesApi.lookup(id, false).pipe(catchError(() => of([] as EmployeeLookupItemDto[])));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => this.employees.set(list));

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.create)
      : authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.create)
      : authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.view);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/projects');
  }

  protected openWorkspace(): void {
    const pid = this.publicId();
    if (!pid) {
      return;
    }
    void this.router.navigate(['/app/projects', pid, 'overview']);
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
    const branchPublicId = raw.branchPublicId.trim();
    const clientPartnerPublicId = raw.clientPartnerPublicId.trim();
    const projectManagerEmployeePublicId = raw.projectManagerEmployeePublicId.trim();
    const currencyPublicId =
      this.defaultCurrency()?.publicId?.trim() ||
      this.reportCurrency.defaultCurrencyPublicId()?.trim() ||
      raw.currencyPublicId.trim();
    const contractValue = Number(raw.contractValue) || 0;
    const costCenterAnnualBudget = Number(raw.costCenterAnnualBudget) || null;
    const billingMethod = Number(raw.billingMethod) as (typeof ProjectBillingMethod)[keyof typeof ProjectBillingMethod];
    const description = raw.description.trim() || null;
    const plannedStartDate = raw.plannedStartDate.trim() || null;
    const plannedEndDate = raw.plannedEndDate.trim() || null;
    const parentCostCenterPublicId = raw.parentCostCenterPublicId.trim() || null;

    this.saving.set(true);
    if (this.isCreate()) {
      this.projectsApi
        .create({
          branchPublicId,
          nameAr,
          nameEn,
          description,
          clientPartnerPublicId,
          projectManagerEmployeePublicId,
          parentCostCenterPublicId,
          costCenterAnnualBudget,
          billingMethod,
          contractValue,
          currencyPublicId,
          plannedStartDate,
          plannedEndDate,
        })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/projects', newId, 'edit'], { replaceUrl: true });
          },
          error: (err: unknown) => this.error.set(resolveProjectFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.projectsApi
      .update(pid, {
        publicId: pid,
        nameAr,
        nameEn,
        description,
        clientPartnerPublicId,
        projectManagerEmployeePublicId,
        billingMethod,
        contractValue,
        currencyPublicId,
        plannedStartDate,
        plannedEndDate,
        actualStartDate: raw.actualStartDate.trim() || null,
        actualEndDate: raw.actualEndDate.trim() || null,
        completionPercentage: Number(raw.completionPercentage) || 0,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('projectForm.saveSuccess'));
          clearFormValidationReveal(this.showFieldErrors);
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(resolveProjectFormError(err, this.i18n)),
      });
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected clientLabel(c: PartnerLookupItem): string {
    return this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
  }

  protected employeeLabel(e: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? e.displayNameEn : e.displayNameAr;
  }

  protected currencyLabel(c: CodeLookupItem): string {
    return this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
  }

  protected costCenterLabel(c: CostCenterLookupDto): string {
    return this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
    this.branchLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as BranchLookupItem[])),
        finalize(() => this.catalogLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (branches) => {
          this.branches.set(branches);
          this.loadPartners();
          this.loadCurrencies();
          this.loadCostCenters();
          if (this.isCreate()) {
            const sessionBranch = normalizeGuidString(this.auth.getSessionBranchPublicId() ?? '');
            const sessionMatch =
              sessionBranch &&
              branches.find((b) => normalizeGuidString(b.publicId) === sessionBranch);
            if (sessionMatch) {
              this.form.controls.branchPublicId.setValue(sessionMatch.publicId);
            } else if (branches.length === 1) {
              this.form.controls.branchPublicId.setValue(branches[0].publicId);
            }
          }
          if (!this.isCreate() && this.publicId() && this.canAccessPage()) {
            this.loadDetail(this.publicId()!);
          }
        },
        error: (err: unknown) => this.error.set(resolveProjectFormError(err, this.i18n)),
      });
  }

  private loadPartners(): void {
    this.partnersApi
      .lookupParents({ partnerType: 1, includeInactive: false })
      .pipe(catchError(() => of([] as PartnerLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.clients.set(list));
  }

  private loadCurrencies(): void {
    this.currencyLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as CodeLookupItem[])),
        switchMap((list) =>
          this.reportCurrency.prepareDocumentCurrencyContext(list).pipe(
            catchError(() =>
              of({
                currencies: list,
                orgDetail: null,
                defaultCurrency: this.reportCurrency.resolveDefaultCurrency(list),
              }),
            ),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ currencies, defaultCurrency }) => {
        this.currencies.set(currencies);
        this.defaultCurrency.set(defaultCurrency);
        this.applyDefaultCurrency(defaultCurrency);
      });
  }

  private applyDefaultCurrency(currency: CodeLookupItem | null): void {
    const publicId = currency?.publicId?.trim();
    if (!publicId) {
      return;
    }
    this.form.controls.currencyPublicId.setValue(publicId, { emitEvent: false });
  }

  private loadCostCenters(): void {
    this.costCentersApi
      .lookup()
      .pipe(catchError(() => of([] as CostCenterLookupDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.costCenters.set(list));
  }

  private loadDetail(publicId: string): void {
    if (!this.canAccessPage()) {
      return;
    }
    this.detailLoading.set(true);
    this.projectsApi
      .getByPublicId(publicId)
      .pipe(
        switchMap((d) => {
          const branchId = normalizeGuidString(d.branchPublicId) || d.branchPublicId.trim();
          if (!branchId) {
            return of({ d, branchId: '', employees: [] as EmployeeLookupItemDto[] });
          }
          return this.employeesApi.lookup(branchId, false).pipe(
            switchMap((employees) => this.ensureManagerInEmployeeList(employees, d.projectManagerEmployeePublicId)),
            map((employees) => ({ d, branchId, employees })),
            catchError(() => of({ d, branchId, employees: [] as EmployeeLookupItemDto[] })),
          );
        }),
        finalize(() => this.detailLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ d, branchId, employees }) => this.patchFromDetail(d, branchId, employees),
        error: (err: unknown) => this.error.set(resolveProjectFormError(err, this.i18n)),
      });
  }

  private ensureManagerInEmployeeList(
    list: EmployeeLookupItemDto[],
    managerPublicId: string,
  ): Observable<EmployeeLookupItemDto[]> {
    const managerId = normalizeGuidString(managerPublicId) || managerPublicId.trim();
    if (!managerId || list.some((e) => normalizeGuidString(e.publicId) === managerId)) {
      return of(list);
    }
    return this.employeesApi.getByPublicId(managerId).pipe(
      map((employee) => [this.toEmployeeLookupItem(employee), ...list]),
      catchError(() => of(list)),
    );
  }

  private toEmployeeLookupItem(employee: EmployeeDetailDto): EmployeeLookupItemDto {
    return {
      publicId: normalizeGuidString(employee.publicId) || employee.publicId,
      employeeCode: employee.employeeCode,
      displayNameAr: `${employee.firstNameAr} ${employee.lastNameAr}`.trim(),
      displayNameEn: `${employee.firstNameEn} ${employee.lastNameEn}`.trim(),
    };
  }

  private patchFromDetail(
    d: ProjectDetailDto,
    branchId: string,
    employees: EmployeeLookupItemDto[],
  ): void {
    this.form.controls.actualStartDate.enable({ emitEvent: false });
    this.form.controls.actualEndDate.enable({ emitEvent: false });
    this.form.controls.completionPercentage.enable({ emitEvent: false });
    if (branchId) {
      this.form.controls.branchPublicId.setValue(branchId, { emitEvent: false });
      this.employees.set(employees);
    }
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      description: d.description ?? '',
      plannedStartDate: d.plannedStartDate ?? '',
      plannedEndDate: d.plannedEndDate ?? '',
      contractValue: d.contractValue,
      costCenterAnnualBudget: d.contractValue,
      clientPartnerPublicId: d.clientPartnerPublicId,
      projectManagerEmployeePublicId: d.projectManagerEmployeePublicId,
      billingMethod: d.billingMethod,
      parentCostCenterPublicId: d.primaryCostCenterPublicId ?? '',
      actualStartDate: d.actualStartDate ?? '',
      actualEndDate: d.actualEndDate ?? '',
      completionPercentage: d.completionPercentage,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.applyDefaultCurrency(this.defaultCurrency());
  }
}
