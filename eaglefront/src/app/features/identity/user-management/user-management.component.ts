import { DecimalPipe } from '@angular/common';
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
import type { RoleSummary } from '../../../core/models/identity.model';
import type { UsersSummaryDto } from '../../../core/models/users.model';
import { UsersService } from '../../../core/users/users.service';
import {
  AppButtonComponent,
  AppConfirmDialogComponent,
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
import {
  mapUserListItemToRow,
  usersListQueryFromFilters,
  type UserAccountStatus,
  type UserManagementRow,
} from './user-list.mapper';

@Component({
  selector: 'app-user-management',
  imports: [
    TranslatePipe,
    DecimalPipe,
    AppListPageComponent,
    AppButtonComponent,
    AppIconButtonComponent,
    AppStatisticCardComponent,
    AppStatusBadgeComponent,
    AppDeleteDialogComponent,
    AppConfirmDialogComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
  ],
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserManagementComponent {
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly usersApi = inject(UsersService);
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

  protected readonly statusFilter = signal<'all' | UserAccountStatus>('all');
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<UserManagementRow[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<UsersSummaryDto | null>(null);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<UserManagementRow | null>(null);
  protected readonly toggleVisible = signal(false);
  protected readonly pendingToggle = signal<UserManagementRow | null>(null);

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row ? this.primaryName(row) || row.userName : '';
  });

  protected readonly toggleMessage = computed(() => {
    const row = this.pendingToggle();
    if (!row) {
      return '';
    }
    const key =
      row.accountStatus === 'inactive'
        ? 'userManagement.confirmActivate'
        : 'userManagement.confirmDeactivate';
    return this.i18n.translate(key);
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'userName',
      header: this.i18n.translate('userManagement.colUsername'),
      sortable: true,
      filter: 'text',
      advancedFilter: true,
      minWidth: '14rem',
    },
    {
      field: 'fullName',
      header: this.i18n.translate('userManagement.colFullName'),
      minWidth: '12rem',
    },
    {
      field: 'email',
      header: this.i18n.translate('userManagement.colEmail'),
      sortable: true,
      filter: 'text',
      minWidth: '12rem',
    },
    {
      field: 'phone',
      header: this.i18n.translate('userManagement.colPhone'),
      minWidth: '9rem',
    },
    {
      field: 'roles',
      header: this.i18n.translate('userManagement.colRoles'),
      minWidth: '12rem',
    },
    {
      field: 'accountStatus',
      header: this.i18n.translate('userManagement.colStatus'),
      filter: 'select',
      filterOptions: [
        { label: this.i18n.translate('userManagement.statusActive'), value: 'active' },
        { label: this.i18n.translate('userManagement.statusLocked'), value: 'locked' },
        { label: this.i18n.translate('userManagement.statusInactive'), value: 'inactive' },
      ],
      minWidth: '10rem',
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
          const statusFromFilter = this.resolveStatusFromEvent(event);
          const q = usersListQueryFromFilters({
            pageNumber: Math.floor(event.first / Math.max(event.rows, 1)) + 1,
            pageSize: event.rows,
            search: event.globalFilter,
            status: statusFromFilter,
          });
          if (event.sortField && event.sortField !== 'fullName' && event.sortField !== 'roles') {
            q.sortBy = event.sortField;
            q.descending = event.sortOrder === -1;
          }
          return this.usersApi.listPaged(q).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items.map(mapUserListItemToRow));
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
    return this.auth.hasPermission('Core.User.View');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Core.User.Create');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.User.Edit');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Core.User.Delete');
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value === 'all' ? 'all' : (value as UserAccountStatus));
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

  protected rowActionsBlocked(row: UserManagementRow): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected canToggleActivity(row: UserManagementRow): boolean {
    return this.hasEditPermission() && row.accountStatus !== 'locked';
  }

  protected openView(row: UserManagementRow): void {
    if (!this.hasViewPermission()) {
      return;
    }
    void this.router.navigate(['/app/user-management', row.publicId]);
  }

  protected openEdit(row: UserManagementRow): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/user-management', row.publicId, 'edit']);
  }

  protected addUser(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/user-management/new');
  }

  protected askDelete(row: UserManagementRow): void {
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
    this.usersApi
      .deleteUser(row.publicId)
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

  protected askToggleActive(row: UserManagementRow): void {
    if (!this.canToggleActivity(row)) {
      return;
    }
    this.pendingToggle.set(row);
    this.toggleVisible.set(true);
  }

  protected executeToggle(): void {
    const row = this.pendingToggle();
    if (!row || !this.canToggleActivity(row)) {
      return;
    }
    const activating = row.accountStatus === 'inactive';
    this.rowBusyPublicId.set(row.publicId);
    const request$ = activating
      ? this.usersApi.updateUser(row.publicId, {
          userName: row.userName,
          fullNameAr: row.fullNameAr,
          fullNameEn: row.fullNameEn,
          email: row.email,
          phone: row.phone,
          isLocked: row.isLocked,
          isActive: true,
        })
      : this.usersApi.deactivateUser(row.publicId);
    request$
      .pipe(
        finalize(() => {
          this.rowBusyPublicId.set(null);
          this.toggleVisible.set(false);
          this.pendingToggle.set(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveActionError(err)),
      });
  }

  protected roleLabel(r: RoleSummary): string {
    return this.i18n.lang() === 'en' ? r.nameEn : r.nameAr;
  }

  protected primaryName(row: UserManagementRow): string {
    return this.i18n.lang() === 'en' ? row.fullNameEn : row.fullNameAr;
  }

  protected secondaryName(row: UserManagementRow): string {
    return this.i18n.lang() === 'en' ? row.fullNameAr : row.fullNameEn;
  }

  protected statusLabelKey(st: UserAccountStatus): string {
    const map: Record<UserAccountStatus, string> = {
      active: 'userManagement.statusActive',
      locked: 'userManagement.statusLocked',
      inactive: 'userManagement.statusInactive',
    };
    return map[st];
  }

  protected statusSeverity(st: UserAccountStatus): 'success' | 'danger' | 'secondary' {
    if (st === 'active') {
      return 'success';
    }
    if (st === 'locked') {
      return 'danger';
    }
    return 'secondary';
  }

  private resolveStatusFromEvent(event: AppTableLazyEvent): 'all' | UserAccountStatus {
    const meta = event.filters['accountStatus'];
    const raw = Array.isArray(meta) ? meta[0]?.value : meta?.value;
    if (raw === 'active' || raw === 'locked' || raw === 'inactive') {
      return raw;
    }
    return this.statusFilter();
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
    this.summarySub = this.usersApi.getSummary().subscribe({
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
        return this.i18n.translate('userManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private resolveActionError(err: unknown): string {
    return this.resolveListError(err);
  }
}
