import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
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
import { Subject, EMPTY, Subscription } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { translateApiErrorCode } from '../../../core/api/translate-api-error-code.util';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { RoleSummary } from '../../../core/models/identity.model';
import type { UsersSummaryDto } from '../../../core/models/users.model';
import type { UsersSummaryQuery } from '../../../core/models/users.model';
import { UsersService } from '../../../core/users/users.service';
import {
  mapUserListItemToRow,
  usersListQueryFromFilters,
  type UserAccountStatus,
  type UserManagementRow,
} from './user-list.mapper';

@Component({
  selector: 'app-user-management',
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly usersApi = inject(UsersService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private summarySub?: Subscription;
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<'all' | UserAccountStatus>('all');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly rows = signal<UserManagementRow[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly summary = signal<UsersSummaryDto | null>(null);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('userManagement.noPermission'), 'user-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const q = usersListQueryFromFilters({
            pageNumber: this.pageIndex() + 1,
            pageSize: this.pageSize,
            search: this.searchQuery(),
            status: this.statusFilter(),
          });
          return this.usersApi.listPaged(q).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items.map(mapUserListItemToRow));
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

    afterNextRender(() => {
      this.ensureUserThenLoad();
    });

    this.destroyRef.onDestroy(() => {
      this.summarySub?.unsubscribe();
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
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

  protected rowActionsBlocked(row: UserManagementRow): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected canToggleActivity(row: UserManagementRow): boolean {
    return this.hasEditPermission() && row.accountStatus !== 'locked' && !row.isSystemUser;
  }

  protected canDeleteUser(row: UserManagementRow): boolean {
    return this.hasDeletePermission() && !row.isSystemUser;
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

  protected confirmDelete(row: UserManagementRow): void {
    if (!this.canDeleteUser(row)) {
      return;
    }
    const msg = this.i18n.translate('userManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.usersApi
      .deleteUser(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveActionError(err)),
      });
  }

  protected toggleActive(row: UserManagementRow): void {
    if (!this.canToggleActivity(row)) {
      return;
    }
    const activating = row.accountStatus === 'inactive';
    const msgKey = activating ? 'userManagement.confirmActivate' : 'userManagement.confirmDeactivate';
    if (!globalThis.confirm?.(this.i18n.translate(msgKey))) {
      return;
    }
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
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveActionError(err)),
      });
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
    this.requestListLoad();
  }

  private buildSummaryQuery(): UsersSummaryQuery {
    const q = usersListQueryFromFilters({
      pageNumber: 1,
      pageSize: 1,
      search: '',
      status: this.statusFilter(),
    });
    return { status: q.status ?? null };
  }

  private loadSummary(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.summarySub?.unsubscribe();
    this.summarySub = this.usersApi.getSummary(this.buildSummaryQuery()).subscribe({
      next: (s) => this.summary.set(s),
      error: () => this.summary.set(null),
    });
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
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
    if (err instanceof ApiBusinessError) {
      for (const code of [err.code, err.message]) {
        const fromCode = translateApiErrorCode(this.i18n, code ?? '', {
          explicitKeys: { 'User.SystemProtected': 'userManagement.errorSystemProtected' },
        });
        if (fromCode) {
          return fromCode;
        }
      }
      if (err.message?.trim()) {
        return err.message;
      }
    }
    return this.resolveListError(err);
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

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value === 'all' ? 'all' : (value as UserAccountStatus));
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.statusFilter.set('all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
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

  protected statusClass(st: UserAccountStatus): string {
    return `um-status um-status--${st}`;
  }
}
