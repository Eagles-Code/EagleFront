import { CommonModule, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, type AbstractControl, type ValidationErrors, type ValidatorFn } from '@angular/forms';
import { finalize, forkJoin, of } from 'rxjs';
import {catchError, startWith } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { DepartmentsService } from '../../../core/hr/departments.service';
import { JobTitlesService } from '../../../core/hr/job-titles.service';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { DepartmentLookupItemDto } from '../../../core/models/department.model';
import type { JobTitleLookupItemDto } from '../../../core/models/job-title.model';
import type {
  ProjectResourceCapacityPlanningCellDto,
  ProjectResourceCapacityPlanningDto,
  ProjectResourceCapacityPlanningEmployeeDto,
  ProjectResourceCapacityPlanningProjectDto,
} from '../../../core/models/project.model';
import { ProjectBillingMethod, ProjectResourceType } from '../../../core/models/project.model';
import { ProjectResourceCapacityPlanningService } from '../../../core/projects/project-resource-capacity-planning.service';
import { ProjectResourceAllocationsService } from '../../../core/projects/project-resource-allocations.service';
import {
  PROJECT_RESOURCE_ALLOCATION_PERMISSIONS,
  authHasProjectPermission,
} from '../../../core/projects/project-permissions';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { resolveProjectWorkspaceError } from '../project.util';

type LoadStatus = 'available' | 'ideal' | 'pressure' | 'exceeded';

interface AllocationDialogState {
  employeePublicId: string;
  employeeName: string;
  projectPublicId: string;
  projectName: string;
  allocationPublicId: string | null;
  percentage: number;
  startDate: string;
  endDate: string;
  readOnly: boolean;
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function threeMonthRange(anchor: Date): { from: string; to: string } {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + 3, 0);
  return { from: formatDate(start), to: formatDate(end) };
}

function defaultPeriodAnchor(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function loadStatus(total: number): LoadStatus {
  if (total <= 0) {
    return 'available';
  }
  if (total <= 100) {
    return 'ideal';
  }
  if (total <= 120) {
    return 'pressure';
  }
  return 'exceeded';
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function allocationDateRangeValidator(): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    if (!(group instanceof FormGroup)) {
      return null;
    }
    const start = String(group.get('startDate')?.value ?? '').trim();
    const end = String(group.get('endDate')?.value ?? '').trim();
    if (!start || !end) {
      return null;
    }
    return end >= start ? null : { dateRange: true };
  };
}

function newAllocationPercentageValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    if (!control.dirty && !control.touched) {
      return null;
    }
    const num = Number(control.value);
    if (!Number.isNaN(num) && num <= 0) {
      return { percentagePositive: true };
    }
    return null;
  };
}

const ALLOCATION_FIELD_ERRORS = {
  percentage: {
    required: 'resourceCapacityPlanning.validation.percentageRequired',
    min: 'resourceCapacityPlanning.validation.percentageMin',
    max: 'resourceCapacityPlanning.validation.percentageMax',
    percentagePositive: 'resourceCapacityPlanning.validation.percentagePositive',
  },
  startDate: {
    required: 'resourceCapacityPlanning.validation.startDateRequired',
  },
  dateRange: {
    dateRange: 'resourceCapacityPlanning.validation.dateRange',
  },
} as const;

@Component({
  selector: 'app-resource-capacity-planning',
  imports: [CommonModule, DecimalPipe, ReactiveFormsModule, FormFieldFooterComponent, TranslatePipe,
    AppDateInputComponent,
  ],
  templateUrl: './resource-capacity-planning.component.html',
  styleUrl: './resource-capacity-planning.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResourceCapacityPlanningComponent {
  protected readonly allocationFieldErrors = ALLOCATION_FIELD_ERRORS;
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProjectResourceCapacityPlanningService);
  private readonly allocationsApi = inject(ProjectResourceAllocationsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly departmentsApi = inject(DepartmentsService);
  private readonly jobTitlesApi = inject(JobTitlesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly branchPublicId = signal('');
  protected readonly departmentPublicId = signal('');
  protected readonly jobTitlePublicId = signal('');
  protected readonly searchInput = signal('');
  protected readonly periodAnchor = signal(defaultPeriodAnchor());
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly departments = signal<DepartmentLookupItemDto[]>([]);
  protected readonly jobTitles = signal<JobTitleLookupItemDto[]>([]);
  protected readonly percentageSuffixRotated = signal(false);
  protected readonly allocationDialog = signal<AllocationDialogState | null>(null);
  protected readonly showAllocationFieldErrors = signal(false);
  protected readonly allocationForm = this.fb.group(
    {
      percentage: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
      startDate: ['', Validators.required],
      endDate: [''],
    },
    { validators: allocationDateRangeValidator() },
  );

  protected readonly startDateValue = toSignal(
    this.allocationForm.controls.startDate.valueChanges.pipe(startWith(this.allocationForm.controls.startDate.value)),
    { initialValue: this.allocationForm.controls.startDate.value },
  );
  protected readonly data = signal<ProjectResourceCapacityPlanningDto>({
    employees: [],
    projects: [],
    cells: [],
    overAllocatedEmployeeCount: 0,
    averageAllocationPercentage: 0,
  });

  protected readonly periodRange = computed(() => threeMonthRange(this.periodAnchor()));
  protected readonly fromDate = computed(() => this.periodRange().from);
  protected readonly toDate = computed(() => this.periodRange().to);

  protected readonly cellMap = computed(
    () =>
      new Map(
        this.data().cells.map((cell) => [
          `${cell.employeePublicId}:${cell.projectPublicId}`,
          cell,
        ]),
      ),
  );

  protected readonly stressedCount = computed(
    () => this.data().employees.filter((employee) => employee.totalAllocationPercentage > 100).length,
  );

  constructor() {
    this.allocationForm.controls.startDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.allocationForm.updateValueAndValidity({ emitEvent: false }));
    this.allocationForm.controls.endDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.allocationForm.updateValueAndValidity({ emitEvent: false }));
    this.loadLookups();
    this.ensureUserThenLoad();
  }

  protected showFieldValidation(control: AbstractControl): boolean {
    return control.invalid && (control.dirty || control.touched);
  }

  protected showDateRangeValidation(): boolean {
    const end = this.allocationForm.controls.endDate;
    const start = this.allocationForm.controls.startDate;
    return (
      this.allocationForm.hasError('dateRange') &&
      (end.dirty || end.touched || start.dirty || start.touched)
    );
  }

  protected hasViewPermission(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_RESOURCE_ALLOCATION_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return (
      authHasProjectPermission(this.auth, PROJECT_RESOURCE_ALLOCATION_PERMISSIONS.create) ||
      authHasProjectPermission(this.auth, PROJECT_RESOURCE_ALLOCATION_PERMISSIONS.edit)
    );
  }

  protected refresh(): void {
    if (!this.hasViewPermission() || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.api
      .get({
        branchPublicId: this.branchPublicId() || null,
        departmentPublicId: this.departmentPublicId() || null,
        jobTitlePublicId: this.jobTitlePublicId() || null,
        search: this.searchInput().trim() || null,
        fromDate: this.fromDate(),
        toDate: this.toDate(),
      })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (payload) => this.data.set(payload),
        error: (err: unknown) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected onBranchChange(value: string): void {
    this.branchPublicId.set(value);
    this.refresh();
  }

  protected onDepartmentChange(value: string): void {
    this.departmentPublicId.set(value);
    this.refresh();
  }

  protected onJobTitleChange(value: string): void {
    this.jobTitlePublicId.set(value);
    this.refresh();
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
  }

  protected applySearch(): void {
    this.refresh();
  }

  protected shiftPeriod(deltaMonths: number): void {
    const anchor = this.periodAnchor();
    this.periodAnchor.set(new Date(anchor.getFullYear(), anchor.getMonth() + deltaMonths, 1));
    this.refresh();
  }

  protected periodLabel(): string {
    const anchor = this.periodAnchor();
    const end = new Date(anchor.getFullYear(), anchor.getMonth() + 2, 1);
    const locale = this.i18n.lang() === 'en' ? 'en-US' : 'ar-SA';
    const monthFmt = new Intl.DateTimeFormat(locale, { month: 'long' });
    const startLabel = monthFmt.format(anchor);
    const endLabel = monthFmt.format(end);
    return `${startLabel} – ${endLabel} ${anchor.getFullYear()}`;
  }

  protected employeeName(employee: ProjectResourceCapacityPlanningEmployeeDto): string {
    return this.i18n.lang() === 'en' ? employee.nameEn : employee.nameAr;
  }

  protected jobTitleName(employee: ProjectResourceCapacityPlanningEmployeeDto): string {
    return this.i18n.lang() === 'en'
      ? employee.jobTitleNameEn ?? ''
      : employee.jobTitleNameAr ?? '';
  }

  protected projectName(project: ProjectResourceCapacityPlanningProjectDto): string {
    return this.i18n.lang() === 'en' ? project.nameEn : project.nameAr;
  }

  protected projectSubtitle(project: ProjectResourceCapacityPlanningProjectDto): string {
    const key = this.billingMethodLabelKey(project.billingMethod);
    return this.i18n.translate(key);
  }

  protected branchName(branch: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? branch.nameEn : branch.nameAr;
  }

  protected departmentOptionName(department: DepartmentLookupItemDto): string {
    return this.i18n.lang() === 'en' ? department.nameEn : department.nameAr;
  }

  protected jobTitleOptionName(jobTitle: JobTitleLookupItemDto): string {
    return this.i18n.lang() === 'en' ? jobTitle.nameEn : jobTitle.nameAr;
  }

  protected cellData(
    employeePublicId: string,
    projectPublicId: string,
  ): ProjectResourceCapacityPlanningCellDto | null {
    return this.cellMap().get(`${employeePublicId}:${projectPublicId}`) ?? null;
  }

  protected employeeStatus(total: number): LoadStatus {
    return loadStatus(total);
  }

  protected cellStatus(total: number, allocation: number | null): LoadStatus {
    if (!allocation || allocation <= 0) {
      return 'available';
    }
    return loadStatus(total);
  }

  protected employeeInitials(employee: ProjectResourceCapacityPlanningEmployeeDto): string {
    return initials(this.employeeName(employee));
  }

  protected exportReport(): void {
    const employees = this.data().employees;
    const projects = this.data().projects;
    if (employees.length === 0 && projects.length === 0) {
      return;
    }
    const headers = [
      this.i18n.translate('resourceCapacityPlanning.employee'),
      ...projects.map((project) => `${project.code} – ${this.projectName(project)}`),
      this.i18n.translate('resourceCapacityPlanning.total'),
    ];
    const rows = employees.map((employee) => {
      const cells = projects.map((project) => {
        const cell = this.cellData(employee.publicId, project.publicId);
        return cell?.allocationPercentage ? String(cell.allocationPercentage) : '0';
      });
      return [
        this.employeeName(employee),
        ...cells,
        String(employee.totalAllocationPercentage),
      ];
    });
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `resource-capacity-${this.fromDate()}-${this.toDate()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.toast.success(this.i18n.translate('resourceCapacityPlanning.exportDone'));
  }

  protected optimizeDistribution(): void {
    this.toast.info(this.i18n.translate('resourceCapacityPlanning.optimizeUnavailable'));
  }

  protected togglePercentageSuffix(): void {
    this.percentageSuffixRotated.update((rotated) => !rotated);
  }

  protected openCell(
    employee: ProjectResourceCapacityPlanningEmployeeDto,
    project: ProjectResourceCapacityPlanningProjectDto,
  ): void {
    if (!this.hasEditPermission()) {
      return;
    }
    const cell = this.cellData(employee.publicId, project.publicId);
    const readOnly = Boolean(cell?.allocationPublicId === null && (cell?.allocationPercentage ?? 0) > 0);
    clearFormValidationReveal(this.showAllocationFieldErrors);
    this.percentageSuffixRotated.set(false);
    this.allocationForm.reset({
      percentage: cell?.allocationPercentage ?? 0,
      startDate: cell?.startDate ?? this.fromDate(),
      endDate: cell?.endDate ?? this.toDate(),
    });
    this.allocationForm.markAsPristine();
    this.allocationForm.markAsUntouched();
    this.allocationDialog.set({
      employeePublicId: employee.publicId,
      employeeName: this.employeeName(employee),
      projectPublicId: project.publicId,
      projectName: this.projectName(project),
      allocationPublicId: cell?.allocationPublicId ?? null,
      percentage: cell?.allocationPercentage ?? 0,
      startDate: cell?.startDate ?? this.fromDate(),
      endDate: cell?.endDate ?? this.toDate(),
      readOnly,
    });
    this.syncPercentageValidators();
  }

  private syncPercentageValidators(): void {
    const isNew = !this.allocationDialog()?.allocationPublicId;
    this.allocationForm.controls.percentage.setValidators(
      isNew
        ? [
            Validators.required,
            Validators.min(0),
            Validators.max(100),
            newAllocationPercentageValidator(),
          ]
        : [Validators.required, Validators.min(0), Validators.max(100)],
    );
    this.allocationForm.controls.percentage.updateValueAndValidity({ emitEvent: false });
  }

  protected closeDialog(): void {
    if (this.saving()) {
      return;
    }
    clearFormValidationReveal(this.showAllocationFieldErrors);
    this.percentageSuffixRotated.set(false);
    this.allocationDialog.set(null);
  }

  protected saveAllocation(): void {
    const dialog = this.allocationDialog();
    if (!dialog || dialog.readOnly || this.saving()) {
      return;
    }

    const raw = this.allocationForm.getRawValue();
    const percentage = Number(raw.percentage);

    if (dialog.allocationPublicId && (Number.isNaN(percentage) || percentage <= 0)) {
      this.performDelete(dialog);
      return;
    }

    if (!dialog.allocationPublicId && (Number.isNaN(percentage) || percentage <= 0)) {
      revealFormValidationErrors(this.allocationForm, this.showAllocationFieldErrors);
      this.toast.warning(this.i18n.translate('resourceCapacityPlanning.validation.formInvalid'));
      return;
    }

    if (this.allocationForm.invalid) {
      revealFormValidationErrors(this.allocationForm, this.showAllocationFieldErrors);
      this.toast.warning(this.i18n.translate('resourceCapacityPlanning.validation.formInvalid'));
      return;
    }

    const startDate = String(raw.startDate ?? '').trim();
    const endDate = String(raw.endDate ?? '').trim();
    this.saving.set(true);
    const done = () => {
      this.saving.set(false);
      clearFormValidationReveal(this.showAllocationFieldErrors);
      this.allocationDialog.set(null);
      this.refresh();
      this.toast.success(this.i18n.translate('resourceCapacityPlanning.saved'));
    };
    const fail = (err: unknown) => {
      this.saving.set(false);
      this.error.set(resolveProjectWorkspaceError(err, this.i18n));
    };

    const payload = {
      resourceType: ProjectResourceType.Employee,
      employeePublicId: dialog.employeePublicId,
      fixedAssetPublicId: null,
      resourceName: null,
      allocationPercentage: Math.max(0, Math.min(100, percentage)),
      capacity: null,
      startDate,
      endDate: endDate || null,
    };

    if (dialog.allocationPublicId) {
      this.allocationsApi
        .update(dialog.projectPublicId, dialog.allocationPublicId, payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: done, error: fail });
      return;
    }

    this.allocationsApi
      .create(dialog.projectPublicId, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: done, error: fail });
  }

  protected deleteAllocation(): void {
    const dialog = this.allocationDialog();
    if (!dialog?.allocationPublicId || this.saving()) {
      return;
    }
    this.performDelete(dialog);
  }

  private performDelete(dialog: AllocationDialogState): void {
    if (!dialog.allocationPublicId) {
      return;
    }
    this.saving.set(true);
    this.allocationsApi
      .delete(dialog.projectPublicId, dialog.allocationPublicId)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showAllocationFieldErrors);
          this.allocationDialog.set(null);
          this.refresh();
          this.toast.success(this.i18n.translate('resourceCapacityPlanning.deleted'));
        },
        error: (err: unknown) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private billingMethodLabelKey(method: number): string {
    switch (method) {
      case ProjectBillingMethod.TimeAndMaterial:
        return 'resourceCapacityPlanning.billingTimeAndMaterial';
      case ProjectBillingMethod.Milestone:
        return 'resourceCapacityPlanning.billingMilestone';
      case ProjectBillingMethod.PercentageOfCompletion:
        return 'resourceCapacityPlanning.billingPercentageOfCompletion';
      default:
        return 'resourceCapacityPlanning.billingFixedPrice';
    }
  }

  private loadLookups(): void {
    forkJoin({
      branches: this.branchLookup.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
      departments: this.departmentsApi.lookup().pipe(catchError(() => of([] as DepartmentLookupItemDto[]))),
      jobTitles: this.jobTitlesApi.lookup().pipe(catchError(() => of([] as JobTitleLookupItemDto[]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, departments, jobTitles }) => {
        this.branches.set(branches);
        this.departments.set(departments);
        this.jobTitles.set(jobTitles);
      });
  }

  private ensureUserThenLoad(): void {
    const load = () => this.refresh();
    const user = this.auth.user();
    if (user?.permissions?.length) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: load,
      error: load,
    });
  }
}
