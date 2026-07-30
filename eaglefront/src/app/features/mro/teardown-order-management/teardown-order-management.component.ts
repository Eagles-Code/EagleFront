import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, finalize, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  TeardownOrderStatus,
  type TeardownOrderListItemDto,
  type TeardownOrderStatusValue,
} from '../../../core/mro/teardown-order.model';
import {
  authHasTeardownOrderCreatePermission,
  authHasTeardownOrderEditPermission,
  authHasTeardownOrderViewPermission,
} from '../../../core/mro/teardown-order-permissions';
import { TeardownOrdersService } from '../../../core/mro/teardown-orders.service';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { resolveTeardownOrderError } from '../../../core/mro/teardown-order-error.util';
import {
  formatTeardownDate,
  teardownOrderReasonLabel,
  teardownOrderStatusBadgeClass,
  teardownOrderStatusLabel,
} from '../teardown-order.util';

@Component({
  selector: 'app-teardown-order-management',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './teardown-order-management.component.html',
  styleUrls: ['./teardown-order-management.component.scss', '../_mro-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeardownOrderManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  protected readonly TeardownOrderStatus = TeardownOrderStatus;
  protected readonly statusOptions = [
    TeardownOrderStatus.Draft,
    TeardownOrderStatus.Confirmed,
    TeardownOrderStatus.PartiallyReinstalled,
    TeardownOrderStatus.Closed,
    TeardownOrderStatus.Cancelled,
  ] as const;

  private readonly auth = inject(AuthService);
  private readonly api = inject(TeardownOrdersService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rows = signal<TeardownOrderListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);

  protected readonly draftBranchId = signal('');
  protected readonly appliedBranchId = signal('');
  protected readonly draftWarehouseId = signal('');
  protected readonly appliedWarehouseId = signal('');
  protected readonly draftStatus = signal<TeardownOrderStatusValue | ''>('');
  protected readonly appliedStatus = signal<TeardownOrderStatusValue | ''>('');
  protected readonly draftSearch = signal('');
  protected readonly appliedSearch = signal('');
  protected readonly draftSerialNo = signal('');
  protected readonly appliedSerialNo = signal('');
  protected readonly draftDateFrom = signal('');
  protected readonly appliedDateFrom = signal('');
  protected readonly draftDateTo = signal('');
  protected readonly appliedDateTo = signal('');

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx };
    }
    return { from: idx * ps + 1, to: Math.min(total, (idx + 1) * ps), idx };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) return [];
    const maxButtons = 7;
    if (n <= maxButtons) return Array.from({ length: n }, (_, i) => i + 1);
    const current = this.pageSlice().idx + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(n, start + maxButtons - 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('teardownOrderManagement.noPermission'), 'teardown-order-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          const status = this.appliedStatus();
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.appliedSearch().trim() || undefined,
              branchPublicId: this.appliedBranchId() || undefined,
              warehousePublicId: this.appliedWarehouseId() || undefined,
              status: status || undefined,
              serialNo: this.appliedSerialNo().trim() || undefined,
              fromUtc: this.appliedDateFrom() ? `${this.appliedDateFrom()}T00:00:00Z` : undefined,
              toUtc: this.appliedDateTo() ? `${this.appliedDateTo()}T23:59:59Z` : undefined,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (list) => {
          this.rows.set(list.items ?? []);
          this.totalCount.set(list.totalCount ?? 0);
          this.totalPages.set(list.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveTeardownOrderError(err, this.i18n));
        },
      });

    afterNextRender(() => this.bootstrap());
  }

  protected hasViewPermission(): boolean {
    return authHasTeardownOrderViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasTeardownOrderCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasTeardownOrderEditPermission(this.auth);
  }

  protected statusLabel(status: TeardownOrderStatusValue): string {
    return teardownOrderStatusLabel(this.i18n, status);
  }

  protected reasonLabel(reason: TeardownOrderListItemDto['reason']): string {
    return teardownOrderReasonLabel(this.i18n, reason);
  }

  protected statusClass(status: TeardownOrderStatusValue): string {
    return teardownOrderStatusBadgeClass(status);
  }

  protected formatDate(dateLike: string): string {
    return formatTeardownDate(this.i18n, dateLike);
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en || ar : ar || en;
  }

  protected onStatusChange(raw: string): void {
    this.draftStatus.set(raw ? (Number(raw) as TeardownOrderStatusValue) : '');
  }

  protected onBranchChange(value: string): void {
    this.draftBranchId.set(value);
    this.draftWarehouseId.set('');
    this.loadWarehouses(value);
  }

  protected applyFilters(): void {
    this.appliedBranchId.set(this.draftBranchId());
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.appliedStatus.set(this.draftStatus());
    this.appliedSearch.set(this.draftSearch().trim());
    this.appliedSerialNo.set(this.draftSerialNo().trim());
    this.appliedDateFrom.set(this.draftDateFrom());
    this.appliedDateTo.set(this.draftDateTo());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') this.applyFilters();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestLoad();
  }

  protected openOrder(row: TeardownOrderListItemDto): void {
    void this.router.navigate(['/app/mro/teardown-orders', row.publicId]);
  }

  protected editOrder(row: TeardownOrderListItemDto, event: Event): void {
    event.stopPropagation();
    void this.router.navigate(['/app/mro/teardown-orders', row.publicId, 'edit']);
  }

  private bootstrap(): void {
    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.branches.set(items ?? []),
        error: () => this.branches.set([]),
      });
    this.ensureUserThenLoad();
  }

  private loadWarehouses(branchPublicId: string): void {
    if (!branchPublicId) {
      this.warehouses.set([]);
      return;
    }
    this.warehousesApi
      .lookup({ branchPublicId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.warehouses.set(items ?? []),
        error: () => this.warehouses.set([]),
      });
  }

  private ensureUserThenLoad(): void {
    const u = this.auth.user();
    if (u?.permissions?.length) {
      this.requestLoad();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.requestLoad(),
      error: () => this.requestLoad(),
    });
  }

  private requestLoad(): void {
    if (!this.hasViewPermission()) return;
    this.listRequest.next();
  }
}
