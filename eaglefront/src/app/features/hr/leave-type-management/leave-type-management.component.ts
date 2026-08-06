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
import { EMPTY, Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import {
  LEAVE_TYPE_PERMISSIONS,
  authHasLeaveTypePermission,
} from '../../../core/hr/leave-type-permissions';
import { LeaveTypesService } from '../../../core/hr/leave-types.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { LeaveTypeListItemDto } from '../../../core/models/leave-type.model';
import { resolveLeaveTypeListError } from '../leave-type.util';

export type LeaveTypePaidFilter = 'all' | 'paid' | 'unpaid';

@Component({
  selector: 'app-leave-type-management',
  imports: [TranslatePipe],
  templateUrl: './leave-type-management.component.html',
  styleUrls: ['./leave-type-management.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveTypeManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(LeaveTypesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 5;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly paidFilter = signal<LeaveTypePaidFilter>('all');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);  protected readonly rows = signal<LeaveTypeListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly listLoaded = signal(false);
  /** API returned zero rows (before client paid filter). */
  protected readonly apiHasNoLeaveTypes = signal(false);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    return {
      from: idx * this.pageSize + 1,
      to: Math.min(total, idx * this.pageSize + slice.length),
      idx,
      slice,
    };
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
        toastPermissionWarning(this.toast, this.i18n.translate('leaveTypeManagement.noPermission'), 'leave-type-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive: true,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.listLoaded.set(true);
          const apiTotal = pr.totalCount ?? 0;
          this.apiHasNoLeaveTypes.set(apiTotal === 0);
          let items = pr.items ?? [];
          const paid = this.paidFilter();
          if (paid === 'paid') {
            items = items.filter((row) => row.isPaid);
          } else if (paid === 'unpaid') {
            items = items.filter((row) => !row.isPaid);
          }
          this.rows.set(items);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.listLoaded.set(true);
          this.apiHasNoLeaveTypes.set(false);
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveLeaveTypeListError(err, this.i18n));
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
    return authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.create);
  }

  protected hasEditPermission(): boolean {
    return authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.edit);
  }

  protected hasDeletePermission(): boolean {
    return authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.delete);
  }

  protected rowActionsBlocked(row: LeaveTypeListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected paymentLabel(row: LeaveTypeListItemDto): string {
    return row.isPaid
      ? this.i18n.translate('leaveTypeManagement.paymentPaid')
      : this.i18n.translate('leaveTypeManagement.paymentUnpaid');
  }

  protected balanceLabel(row: LeaveTypeListItemDto): string {
    return this.i18n.translate('leaveTypeManagement.daysCount', {
      count: row.annualBalanceDays,
    });
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/hr/leave-types/new');
  }

  protected openEdit(row: LeaveTypeListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/hr/leave-types', row.publicId, 'edit']);
  }

  protected confirmDelete(row: LeaveTypeListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('leaveTypeManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveLeaveTypeListError(err, this.i18n)),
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

  protected onPaidFilterChange(value: string): void {
    this.paidFilter.set(value === 'paid' || value === 'unpaid' ? value : 'all');
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.paidFilter.set('all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  private ensureUserThenLoad(): void {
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
