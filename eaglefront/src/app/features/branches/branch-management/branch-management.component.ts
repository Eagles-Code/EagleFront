import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { forkJoin, EMPTY, Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../core/models/branch.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import { BranchesService } from '../../../core/branches/branches.service';
import { OrganizationService } from '../../../core/organizations/organization.service';

@Component({
  selector: 'app-branch-management',
  imports: [TranslatePipe],
  templateUrl: './branch-management.component.html',
  styleUrl: './branch-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BranchManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly branchesApi = inject(BranchesService);
  private readonly orgApi = inject(OrganizationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly organizationFilter = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);  protected readonly rows = signal<BranchListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statInactive = signal<number | null>(null);

  protected readonly organizations = signal<CodeLookupItem[]>([]);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('branchManagement.noPermission'), 'branch-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);          const org = this.organizationFilter().trim();
          return this.branchesApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive: this.includeInactive(),
              organizationPublicId: org.length ? org : null,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items);
          this.totalCount.set(pr.totalCount);
          this.totalPages.set(pr.totalPages);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveListError(err));
        },
      });

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.statsLoading.set(true);
          const org = this.organizationFilter().trim();
          const orgParam = org.length ? org : null;
          return forkJoin({
            all: this.branchesApi.listPaged({
              pageNumber: 1,
              pageSize: 1,
              includeInactive: true,
              organizationPublicId: orgParam,
            }),
            active: this.branchesApi.listPaged({
              pageNumber: 1,
              pageSize: 1,
              includeInactive: false,
              organizationPublicId: orgParam,
            }),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ all, active }) => {
          const total = all.totalCount;
          const activeCount = active.totalCount;
          this.statTotal.set(total);
          this.statActive.set(activeCount);
          this.statInactive.set(Math.max(0, total - activeCount));
        },
        error: () => {
          this.statTotal.set(null);
          this.statActive.set(null);
          this.statInactive.set(null);
        },
      });

    afterNextRender(() => {
      this.ensureUserThenLoad();
    });

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Branch.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Branch.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Core.Branch.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Core.Branch.Delete');
  }

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx: 0, slice };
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

  protected rowActionsBlocked(row: BranchListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected branchName(row: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected branchNameSecondary(row: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected orgLabel(publicId: string): string {
    const o = this.organizations().find((x) => x.publicId === publicId);
    if (!o) {
      return publicId || '—';
    }
    return this.i18n.lang() === 'en' ? o.nameEn : o.nameAr;
  }

  protected branchInitial(row: BranchListItemDto): string {
    const name = this.branchName(row).trim();
    return name.length ? name.charAt(0) : '?';
  }

  protected openEdit(row: BranchListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/branches', row.publicId, 'edit']);
  }

  protected addBranch(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/branches/new');
  }

  protected confirmDelete(row: BranchListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('branchManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.branchesApi
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveListError(err)),
      });
  }

  private ensureUserThenLoad(): void {
    const loadOrgs = () => {
      this.orgApi.getLookup().subscribe({
        next: (list) => this.organizations.set(list),
        error: () => this.organizations.set([]),
      });
    };
    if (this.auth.user()) {
      loadOrgs();
      this.refreshData();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        loadOrgs();
        this.refreshData();
      },
      error: () => {
        loadOrgs();
        this.refreshData();
      },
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

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('branchManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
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

  protected onOrganizationChange(value: string): void {
    this.organizationFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.organizationFilter.set('');
    this.includeInactive.set(true);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }
}
