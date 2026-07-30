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
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { RoleListItemDto } from '../../../core/models/roles.model';
import type { RolesSummaryDto } from '../../../core/models/roles.model';
import { RolesService } from '../../../core/roles/roles.service';

@Component({
  selector: 'app-role-management',
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './role-management.component.html',
  styleUrl: './role-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly rolesApi = inject(RolesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private summarySub?: Subscription;
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);  protected readonly rows = signal<RoleListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly summary = signal<RolesSummaryDto | null>(null);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('roleManagement.noPermission'), 'role-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);          const st = this.statusFilter();
          const includeInactive = st !== 'active';
          return this.rolesApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery(),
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

  protected confirmDelete(row: RoleListItemDto): void {
    if (!this.hasDeletePermission() || row.isSystemRole) {
      return;
    }
    const msg = this.i18n.translate('roleManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.rolesApi
      .deleteRole(row.publicId)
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
        return this.i18n.translate('roleManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private resolveActionError(err: unknown): string {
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
      this.requestListLoad();
    }, 350);
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value === 'all' ? 'all' : value === 'active' ? 'active' : 'inactive');
    this.pageIndex.set(0);
    this.requestListLoad();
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

  protected statusLabelKey(row: RoleListItemDto): string {
    return row.isActive ? 'roleManagement.statusActive' : 'roleManagement.statusInactive';
  }

  protected statusClass(row: RoleListItemDto): string {
    return row.isActive ? 'um-status um-status--active' : 'um-status um-status--inactive';
  }

  protected typeLabelKey(row: RoleListItemDto): string {
    return row.isSystemRole ? 'roleManagement.typeSystem' : 'roleManagement.typeCustom';
  }
}
