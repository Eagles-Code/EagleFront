import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { DepartmentsService } from '../../../core/hr/departments.service';
import {
  JOB_TITLE_PERMISSIONS,
  authHasJobTitlePermission,
} from '../../../core/hr/job-title-permissions';
import { JobTitlesService } from '../../../core/hr/job-titles.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { DepartmentLookupItemDto } from '../../../core/models/department.model';
import type { JobTitleListItemDto } from '../../../core/models/job-title.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { resolveJobTitleListError } from '../job-title.util';

@Component({
  selector: 'app-job-title-management',
  imports: [TranslatePipe],
  templateUrl: './job-title-management.component.html',
  styleUrls: ['./job-title-management.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobTitleManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(JobTitlesService);
  private readonly departmentsApi = inject(DepartmentsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly departmentFilter = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);  protected readonly rows = signal<JobTitleListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly departments = signal<DepartmentLookupItemDto[]>([]);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('jobTitleManagement.noPermission'), 'job-title-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);          const deptId = this.departmentFilter().trim() || null;
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive: true,
              departmentPublicId: deptId,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveJobTitleListError(err, this.i18n));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasJobTitlePermission(this.auth, JOB_TITLE_PERMISSIONS.view);
  }

  protected needsReloginForView(): boolean {
    return (
      this.auth.needsReloginForApiPermission(JOB_TITLE_PERMISSIONS.view) ||
      this.auth.needsReloginForApiPermission('hr.job-title.view')
    );
  }

  protected hasEditPermission(): boolean {
    return authHasJobTitlePermission(this.auth, JOB_TITLE_PERMISSIONS.edit);
  }

  protected hasCreatePermission(): boolean {
    return authHasJobTitlePermission(this.auth, JOB_TITLE_PERMISSIONS.create);
  }

  protected hasDeletePermission(): boolean {
    return authHasJobTitlePermission(this.auth, JOB_TITLE_PERMISSIONS.delete);
  }

  protected rowActionsBlocked(row: JobTitleListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected departmentLabel(row: JobTitleListItemDto): string {
    const fromRow =
      this.i18n.lang() === 'en'
        ? row.departmentNameEn?.trim() || row.departmentNameAr?.trim()
        : row.departmentNameAr?.trim() || row.departmentNameEn?.trim();
    if (fromRow) {
      return fromRow;
    }
    const pid = row.departmentPublicId?.trim();
    if (!pid) {
      return '—';
    }
    const key = normalizeGuidString(pid) || pid;
    const d = this.departments().find((x) => (normalizeGuidString(x.publicId) || x.publicId) === key);
    if (!d) {
      return '—';
    }
    return this.i18n.lang() === 'en' ? d.nameEn : d.nameAr;
  }

  protected departmentChipLabel(dept: DepartmentLookupItemDto): string {
    return this.i18n.lang() === 'en' ? dept.nameEn : dept.nameAr;
  }

  protected isDepartmentFilterActive(deptId: string): boolean {
    const current = normalizeGuidString(this.departmentFilter()) || this.departmentFilter();
    const target = normalizeGuidString(deptId) || deptId;
    return current === target;
  }

  protected isAllDepartmentsActive(): boolean {
    return !this.departmentFilter().trim();
  }

  protected employeeCountDisplay(row: JobTitleListItemDto): string {
    if (row.employeeCount === null || row.employeeCount === undefined) {
      return '—';
    }
    return String(row.employeeCount);
  }

  protected departmentPillClass(row: JobTitleListItemDto): string {
    const pid = row.departmentPublicId?.trim();
    if (!pid) {
      return 'jtm-dept-pill jtm-dept-pill--neutral';
    }
    const idx = this.departments().findIndex(
      (d) => (normalizeGuidString(d.publicId) || d.publicId) === (normalizeGuidString(pid) || pid),
    );
    const mod = idx >= 0 ? (idx % 5) + 1 : 0;
    return `jtm-dept-pill jtm-dept-pill--${mod || 'neutral'}`;
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/hr/job-titles/new');
  }

  protected openEdit(row: JobTitleListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/hr/job-titles', row.publicId, 'edit']);
  }

  protected confirmDelete(row: JobTitleListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('jobTitleManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveJobTitleListError(err, this.i18n)),
      });
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(this.searchInput());
      this.pageIndex.set(0);
      this.requestListLoad();
    }, 350);
  }

  protected onDepartmentFilterChange(deptId: string): void {
    this.departmentFilter.set(deptId);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.departmentFilter.set('');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  private ensureUserThenLoad(): void {
    this.departmentsApi
      .lookup()
      .pipe(catchError(() => of([] as DepartmentLookupItemDto[])))
      .subscribe((items) => this.departments.set(items));

    const load = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: load,
      error: load,
    });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }
}
