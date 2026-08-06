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
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import {
  DEPARTMENT_PERMISSIONS,
  authHasDepartmentPermission,
} from '../../../core/hr/department-permissions';
import { DepartmentsService } from '../../../core/hr/departments.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import type { DepartmentDetailDto } from '../../../core/models/department.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { resolveDepartmentFormError } from '../department.util';

export interface BranchDepartmentStat {
  branchPublicId: string;
  nameAr: string;
  nameEn: string;
  count: number;
}

@Component({
  selector: 'app-add-edit-department',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-department.component.html',
  styleUrls: ['./add-edit-department.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditDepartmentComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly departmentsApi = inject(DepartmentsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly costCentersApi = inject(CostCentersService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly branchStats = signal<BranchDepartmentStat[]>([]);
  protected readonly costCenterOptions = signal<CostCenterLookupDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    branchPublicId: ['', Validators.required],
    costCenterPublicId: [''],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    isActive: [true],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'departmentForm.pageTitleCreate' : 'departmentForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'departmentForm.pageSubtitleCreate' : 'departmentForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'departmentForm.breadcrumbCreate' : 'departmentForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('departmentForm.noPermission'), 'add-edit-department-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
      this.form.controls.code.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
    this.loadCostCenters();
  }

  private loadCostCenters(): void {
    this.costCentersApi
      .lookup()
      .pipe(
        catchError(() => of([] as CostCenterLookupDto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => this.costCenterOptions.set(list));
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('departmentForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('departmentForm.activityOn')
      : this.i18n.translate('departmentForm.activityOff');
  }

  protected branchStatLabel(stat: BranchDepartmentStat): string {
    return this.i18n.lang() === 'en' ? stat.nameEn : stat.nameAr;
  }

  protected branchStatCountLabel(count: number): string {
    if (count === 1) {
      return this.i18n.translate('departmentForm.branchStatsCount', { count });
    }
    return this.i18n.translate('departmentForm.branchStatsCounts', { count });
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasDepartmentPermission(this.auth, DEPARTMENT_PERMISSIONS.create)
      : authHasDepartmentPermission(this.auth, DEPARTMENT_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasDepartmentPermission(this.auth, DEPARTMENT_PERMISSIONS.create)
      : authHasDepartmentPermission(this.auth, DEPARTMENT_PERMISSIONS.view);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/departments');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();
    const branchPublicId = raw.branchPublicId.trim() || null;
    const costCenterPublicId = raw.costCenterPublicId?.trim() || null;

    this.saving.set(true);
    if (this.isCreate()) {
      this.departmentsApi
        .create({ nameAr, nameEn, branchPublicId, costCenterPublicId })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/hr/departments', newId, 'edit'], { replaceUrl: true });
          },
          error: (err: unknown) => this.error.set(resolveDepartmentFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.departmentsApi
      .update(pid, {
        nameAr,
        nameEn,
        branchPublicId,
        costCenterPublicId,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('departmentForm.saveSuccess'));
          this.loadDetail(pid);
          this.loadBranchStats();
        },
        error: (err: unknown) => this.error.set(resolveDepartmentFormError(err, this.i18n)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);    this.branchLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as BranchLookupItem[])),
        finalize(() => this.catalogLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (branches) => {
          this.branches.set(branches);
          this.buildBranchStats(branches);
          if (!this.isCreate() && this.publicId() && this.canAccessPage()) {
            this.loadDetail(this.publicId()!);
          }
        },
        error: (err: unknown) => this.error.set(resolveDepartmentFormError(err, this.i18n)),
      });
  }

  private loadBranchStats(): void {
    this.buildBranchStats(this.branches());
  }

  private buildBranchStats(branches: BranchLookupItem[]): void {
    this.departmentsApi
      .listPaged({ pageNumber: 1, pageSize: 500, includeInactive: true })
      .pipe(catchError(() => of({ items: [], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 500 })))
      .subscribe((result) => {
        const counts = new Map<string, number>();
        for (const row of result.items ?? []) {
          const bid = row.branchPublicId?.trim();
          if (!bid) {
            continue;
          }
          const key = normalizeGuidString(bid) || bid;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const stats: BranchDepartmentStat[] = branches.map((b) => {
          const key = normalizeGuidString(b.publicId) || b.publicId;
          return {
            branchPublicId: b.publicId,
            nameAr: b.nameAr,
            nameEn: b.nameEn,
            count: counts.get(key) ?? 0,
          };
        });
        stats.sort((a, b) => b.count - a.count);
        this.branchStats.set(stats);
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.canAccessPage()) {
      return;
    }
    this.detailLoading.set(true);
    this.departmentsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(resolveDepartmentFormError(err, this.i18n)),
      });
  }

  private patchFromDetail(d: DepartmentDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    const branchId = normalizeGuidString(d.branchPublicId ?? '') || d.branchPublicId || '';
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      branchPublicId: branchId,
      costCenterPublicId: d.costCenterPublicId ?? '',
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
  }
}
