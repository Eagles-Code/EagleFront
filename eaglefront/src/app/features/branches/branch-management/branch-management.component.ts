import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import {
  AppButtonComponent,
  AppDeleteDialogComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppStatisticCardComponent,
  AppStatusBadgeComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../shared/components';
import { appTableLazyToPageQuery } from '../../../shared/utils/app-table-lazy.util';

@Component({
  selector: 'app-branch-management',
  imports: [
    TranslatePipe,
    AppListPageComponent,
    AppStatisticCardComponent,
    AppButtonComponent,
    AppIconButtonComponent,
    AppStatusBadgeComponent,
    AppDeleteDialogComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
  ],
  templateUrl: './branch-management.component.html',
  styleUrl: './branch-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BranchManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly branchesApi = inject(BranchesService);
  private readonly orgApi = inject(OrganizationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private readonly statsRequest = new Subject<void>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly organizationFilter = signal('');
  protected readonly includeInactive = signal(true);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<BranchListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<BranchListItemDto | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statInactive = signal<number | null>(null);

  protected readonly organizations = signal<CodeLookupItem[]>([]);

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'code',
      header: this.i18n.translate('branchManagement.colCode'),
      minWidth: '8rem',
    },
    {
      field: 'name',
      header: this.i18n.translate('branchManagement.colName'),
      minWidth: '14rem',
    },
    {
      field: 'organizationPublicId',
      header: this.i18n.translate('branchManagement.colOrganization'),
      minWidth: '12rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('branchManagement.colStatus'),
      minWidth: '9rem',
    },
  ]);

  constructor() {
    this.listRequest
      .pipe(
        switchMap((event) => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.error.set(null);
          this.lastLazy = event;
          const page = appTableLazyToPageQuery(event);
          const org = this.organizationFilter().trim();
          return this.branchesApi
            .listPaged({
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
              search: page.search || null,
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
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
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

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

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

  protected askDelete(row: BranchListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    this.pendingDelete.set(row);
    this.deleteVisible.set(true);
  }

  protected executeDelete(): void {
    const row = this.pendingDelete();
    if (!row || !this.hasDeletePermission()) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.branchesApi
      .delete(row.publicId)
      .pipe(
        finalize(() => {
          this.rowBusyPublicId.set(null);
          this.deleteVisible.set(false);
          this.pendingDelete.set(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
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
    this.listRequest.next(this.lastLazy);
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

  protected onOrganizationChange(value: string): void {
    this.organizationFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
    this.requestStats();
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected refresh(): void {
    this.organizationFilter.set('');
    this.includeInactive.set(true);
    this.listRequest.next({
      ...this.lastLazy,
      first: 0,
      globalFilter: '',
      filters: {},
    });
    this.requestStats();
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }
}
