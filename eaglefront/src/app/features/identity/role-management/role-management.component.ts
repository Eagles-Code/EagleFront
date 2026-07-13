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
import { Subject, EMPTY, Subscription } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { RoleListItemDto, RolesSummaryDto } from '../../../core/models/roles.model';
import { RolesService } from '../../../core/roles/roles.service';
import {
  AppButtonComponent,
  AppDeleteDialogComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../shared/components';

@Component({
  selector: 'app-role-management',
  imports: [
    TranslatePipe,
    AppListPageComponent,
    AppButtonComponent,
    AppIconButtonComponent,
    AppDeleteDialogComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
  ],
  templateUrl: './role-management.component.html',
  styleUrl: './role-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleManagementComponent {
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly rolesApi = inject(RolesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private summarySub?: Subscription;
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<RoleListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<RolesSummaryDto | null>(null);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<RoleListItemDto | null>(null);

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'code',
      header: this.i18n.translate('roleManagement.colCode'),
      sortable: true,
      filter: 'text',
      minWidth: '10rem',
    },
    {
      field: 'nameAr',
      header: this.i18n.translate('roleManagement.colNameAr'),
      minWidth: '12rem',
    },
    {
      field: 'nameEn',
      header: this.i18n.translate('roleManagement.colNameEn'),
      minWidth: '12rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('roleManagement.colStatus'),
      filter: 'boolean',
      minWidth: '9rem',
    },
    {
      field: 'isSystemRole',
      header: this.i18n.translate('roleManagement.colType'),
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
          const st = this.statusFilter();
          const includeInactive = st !== 'active';
          return this.rolesApi
            .listPaged({
              pageNumber: Math.floor(event.first / Math.max(event.rows, 1)) + 1,
              pageSize: event.rows,
              search: event.globalFilter,
              includeInactive,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          let items = pr.items;
          if (this.statusFilter() === 'inactive') {
            items = items.filter((r) => !r.isActive);
          }
          this.rows.set(items);
          this.totalCount.set(pr.totalCount);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.error.set(this.resolveListError(err));
        },
      });

    afterNextRender(() => {
      this.ensureUserThenLoad();
    });

    this.destroyRef.onDestroy(() => {
      this.summarySub?.unsubscribe();
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Role.View');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Core.Role.Create');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Role.Edit');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Core.Role.Delete');
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value === 'all' ? 'all' : value === 'active' ? 'active' : 'inactive');
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected refresh(): void {
    this.statusFilter.set('all');
    this.listRequest.next({
      ...this.lastLazy,
      first: 0,
      globalFilter: '',
      filters: {},
    });
    this.loadSummary();
  }

  protected rowActionsBlocked(row: RoleListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected openView(row: RoleListItemDto): void {
    if (!this.hasViewPermission()) {
      return;
    }
    void this.router.navigate(['/app/role-management', row.publicId]);
  }

  protected openEdit(row: RoleListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/role-management', row.publicId, 'edit']);
  }

  protected openPermissions(row: RoleListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/role-management', row.publicId, 'permissions']);
  }

  protected addRole(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/role-management/new');
  }

  protected askDelete(row: RoleListItemDto): void {
    if (!this.hasDeletePermission() || row.isSystemRole) {
      return;
    }
    this.pendingDelete.set(row);
    this.deleteVisible.set(true);
  }

  protected executeDelete(): void {
    const row = this.pendingDelete();
    if (!row || !this.hasDeletePermission() || row.isSystemRole) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.rolesApi
      .deleteRole(row.publicId)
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
        error: (err: unknown) => this.error.set(this.resolveActionError(err)),
      });
  }

  protected statusLabelKey(row: RoleListItemDto): string {
    return row.isActive ? 'roleManagement.statusActive' : 'roleManagement.statusInactive';
  }

  protected statusClass(row: RoleListItemDto): string {
    return row.isActive ? 'um-status um-status--active' : 'um-status um-status--inactive';
  }

  protected typeLabelKey(row: RoleListItemDto): string {
    return row.isSystemRole ? 'roleManagement.typeSystem' : 'roleManagement.typeCustom';
  }

  private ensureUserThenLoad(): void {
    if (this.auth.user()) {
      this.refreshData();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.refreshData(),
      error: () => this.refreshData(),
    });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loadSummary();
    this.listRequest.next(this.lastLazy);
  }

  private loadSummary(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.summarySub?.unsubscribe();
    this.summarySub = this.rolesApi.getSummary().subscribe({
      next: (s) => this.summary.set(s),
      error: () => this.summary.set(null),
    });
  }

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('roleManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private resolveActionError(err: unknown): string {
    return this.resolveListError(err);
  }
}
