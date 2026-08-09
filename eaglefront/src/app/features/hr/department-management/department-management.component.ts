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
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import {
  DEPARTMENT_PERMISSIONS,
  authHasDepartmentPermission,
} from '../../../core/hr/department-permissions';
import { DepartmentsService } from '../../../core/hr/departments.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { DepartmentListItemDto } from '../../../core/models/department.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { resolveDepartmentListError } from '../department.util';

export type DepartmentStatusFilter = 'all' | 'active' | 'inactive';

@Component({
  selector: 'app-department-management',
  imports: [TranslatePipe],
  templateUrl: './department-management.component.html',
  styleUrls: ['./department-management.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DepartmentManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(DepartmentsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<DepartmentStatusFilter>('all');
  protected readonly branchFilter = signal('');
  protected readonly showAdvancedFilter = signal(false);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<DepartmentListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActiveBranches = signal<number | null>(null);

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

  protected readonly hasActiveFilters = computed(() => {
    return Boolean(this.branchFilter().trim()) || this.statusFilter() !== 'all';
  });

  protected readonly activeBranchChipName = computed(() => {
    const id = normalizeGuidString(this.branchFilter());
    if (!id) {
      return '';
    }
    const b = this.branches().find((x) => (normalizeGuidString(x.publicId) || x.publicId) === id);
    if (!b) {
      return '';
    }
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('departmentManagement.noPermission'), 'department-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const status = this.statusFilter();
          const includeInactive = status !== 'active';
          const branchId = this.branchFilter().trim() || null;
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive,
              branchPublicId: branchId,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          let items = pr.items ?? [];
          const status = this.statusFilter();
          if (status === 'inactive') {
            items = items.filter((r) => !r.isActive);
          } else if (status === 'active') {
            items = items.filter((r) => r.isActive);
          }
          this.rows.set(items);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveDepartmentListError(err, this.i18n));
        },
      });

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.statsLoading.set(true);
          const base = this.buildStatsListQuery();
          return forkJoin({
            all: this.api.listPaged(base),
            sample: this.api
              .listPaged({ ...base, pageSize: 500 })
              .pipe(
                catchError(() =>
                  of({ items: [], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 500 }),
                ),
              ),
          }).pipe(
            catchError(() => EMPTY),
            finalize(() => this.statsLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ all, sample }) => {
          this.statTotal.set(all.totalCount ?? 0);
          const ids = new Set<string>();
          for (const row of sample.items ?? []) {
            const bid = row.branchPublicId?.trim();
            if (bid) {
              ids.add(normalizeGuidString(bid) || bid);
            }
          }
          this.statActiveBranches.set(ids.size);
        },
        error: () => {
          this.statTotal.set(null);
          this.statActiveBranches.set(null);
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
    return authHasDepartmentPermission(this.auth, DEPARTMENT_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return authHasDepartmentPermission(this.auth, DEPARTMENT_PERMISSIONS.edit);
  }

  protected hasCreatePermission(): boolean {
    return authHasDepartmentPermission(this.auth, DEPARTMENT_PERMISSIONS.create);
  }

  protected hasDeletePermission(): boolean {
    return authHasDepartmentPermission(this.auth, DEPARTMENT_PERMISSIONS.delete);
  }

  protected rowActionsBlocked(row: DepartmentListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected branchLabel(row: DepartmentListItemDto): string {
    const fromRow =
      this.i18n.lang() === 'en'
        ? row.branchNameEn?.trim() || row.branchNameAr?.trim()
        : row.branchNameAr?.trim() || row.branchNameEn?.trim();
    if (fromRow) {
      return fromRow;
    }
    const pid = row.branchPublicId?.trim();
    if (!pid) {
      return '—';
    }
    const key = normalizeGuidString(pid) || pid;
    const b = this.branches().find((x) => (normalizeGuidString(x.publicId) || x.publicId) === key);
    if (!b) {
      return '—';
    }
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected employeeCountDisplay(row: DepartmentListItemDto): string {
    if (row.employeeCount === null || row.employeeCount === undefined) {
      return '—';
    }
    return String(row.employeeCount);
  }

  protected statCountDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  protected statUnavailable(): string {
    return this.i18n.translate('departmentManagement.statUnavailable');
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/hr/departments/new');
  }

  protected openEdit(row: DepartmentListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/hr/departments', row.publicId, 'edit']);
  }

  protected confirmDelete(row: DepartmentListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('departmentManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveDepartmentListError(err, this.i18n)),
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
      this.refreshData();
    }, 350);
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onStatusChange(value: string): void {
    const v = value as DepartmentStatusFilter;
    this.statusFilter.set(v === 'active' || v === 'inactive' ? v : 'all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected toggleAdvancedFilter(): void {
    this.showAdvancedFilter.update((v) => !v);
  }

  protected clearAllFilters(): void {
    this.branchFilter.set('');
    this.statusFilter.set('all');
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected removeBranchFilter(): void {
    this.branchFilter.set('');
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected removeStatusFilter(): void {
    this.statusFilter.set('all');
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.branchFilter.set('');
    this.statusFilter.set('all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  private ensureUserThenLoad(): void {
    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])))
      .subscribe((items) => this.branches.set(items));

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
    this.requestStats();
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private requestStats(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.statsRequest.next();
  }

  private listIncludeInactive(): boolean {
    return this.statusFilter() !== 'active';
  }

  private buildStatsListQuery(overrides: { pageSize?: number } = {}) {
    const branchId = this.branchFilter().trim() || null;
    return {
      pageNumber: 1,
      pageSize: overrides.pageSize ?? 1,
      search: this.searchQuery() || null,
      includeInactive: this.listIncludeInactive(),
      branchPublicId: branchId,
    };
  }
}
