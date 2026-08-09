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
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  WarehouseCostingMethod,
  type WarehouseListItemDto,
} from '../../../core/models/warehouse.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';

@Component({
  selector: 'app-warehouse-management',
  imports: [TranslatePipe],
  templateUrl: './warehouse-management.component.html',
  styleUrl: './warehouse-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly branchFilter = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<WarehouseListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly clientRows = signal<WarehouseListItemDto[]>([]);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statBranches = signal<number | null>(null);
  protected readonly statCostingLabel = signal<string | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly useClientPaging = computed(() => this.branchFilter().trim().length > 0);

  protected readonly filteredClientRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    let list = this.clientRows();
    if (!this.includeInactive()) {
      list = list.filter((r) => r.isActive);
    }
    if (!q) {
      return list;
    }
    return list.filter((r) => {
      const name = `${r.nameAr} ${r.nameEn} ${r.code}`.toLowerCase();
      return name.includes(q);
    });
  });

  protected readonly pageSlice = computed(() => {
    if (this.useClientPaging()) {
      const all = this.filteredClientRows();
      const total = all.length;
      const idx = this.pageIndex();
      const ps = this.pageSize;
      const slice = all.slice(idx * ps, idx * ps + ps);
      if (total === 0) {
        return { from: 0, to: 0, idx, slice };
      }
      return { from: idx * ps + 1, to: Math.min(total, (idx + 1) * ps), idx, slice };
    }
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

  protected readonly displayTotalCount = computed(() =>
    this.useClientPaging() ? this.filteredClientRows().length : this.totalCount(),
  );

  protected readonly displayTotalPages = computed(() => {
    if (this.useClientPaging()) {
      const n = this.filteredClientRows().length;
      return n === 0 ? 0 : Math.ceil(n / this.pageSize);
    }
    return this.totalPages();
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.displayTotalPages();
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('warehouseManagement.noPermission'), 'warehouse-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const branch = this.branchFilter().trim();
          if (branch) {
            return this.warehousesApi
              .listByBranchLookup({
                branchPublicId: branch,
                includeInactive: this.includeInactive(),
              })
              .pipe(
                catchError(() => of([] as WarehouseListItemDto[])),
                finalize(() => this.loading.set(false)),
              );
          }
          return this.warehousesApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive: this.includeInactive(),
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          if (this.useClientPaging()) {
            const items = result as WarehouseListItemDto[];
            this.clientRows.set(items);
            const total = this.filteredClientRows().length;
            this.totalCount.set(total);
            this.totalPages.set(total === 0 ? 0 : Math.ceil(total / this.pageSize));
            return;
          }
          const pr = result as { items: WarehouseListItemDto[]; totalCount: number; totalPages: number };
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.clientRows.set([]);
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
          const branch = this.branchFilter().trim();
          if (branch) {
            return forkJoin({
              branchItems: this.warehousesApi
                .listByBranchLookup({
                  branchPublicId: branch,
                  includeInactive: this.includeInactive(),
                })
                .pipe(catchError(() => of([] as WarehouseListItemDto[]))),
              branchList: this.branchLookup.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
            }).pipe(
              map(({ branchItems, branchList }) => {
                const filtered = this.filterWarehouseStatsItems(branchItems);
                const active = filtered.filter((r) => r.isActive);
                return {
                  all: { totalCount: filtered.length },
                  active: { totalCount: active.length },
                  sample: { items: filtered },
                  branchList,
                };
              }),
              finalize(() => this.statsLoading.set(false)),
            );
          }
          return forkJoin({
            all: this.warehousesApi.listPaged(this.buildStatsListQuery()),
            active: this.warehousesApi.listPaged(this.buildStatsListQuery({ includeInactive: false })),
            sample: this.warehousesApi.listPaged({ ...this.buildStatsListQuery(), pageSize: 100 }),
            branchList: this.branchLookup.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ all, active, sample, branchList }) => {
          this.statTotal.set(all.totalCount);
          this.statActive.set(active.totalCount);
          this.statBranches.set(branchList.length);
          this.statCostingLabel.set(this.computePrevailingCosting(sample.items ?? []));
        },
        error: () => {
          this.statTotal.set(null);
          this.statActive.set(null);
          this.statBranches.set(null);
          this.statCostingLabel.set(null);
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
    return this.auth.hasPermission('Core.Warehouse.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Warehouse.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Core.Warehouse.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Core.Warehouse.Delete');
  }

  protected rowActionsBlocked(row: WarehouseListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected warehouseName(row: WarehouseListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected warehouseNameSecondary(row: WarehouseListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected branchLabel(branchPublicId: string): string {
    const pid = normalizeGuidString(branchPublicId);
    const b = this.branches().find((x) => normalizeGuidString(x.publicId) === pid);
    if (!b) {
      return branchPublicId || '—';
    }
    const name = this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
    return b.code ? `${name} (${b.code})` : name;
  }

  protected costingLabel(method: number): string {
    if (method === WarehouseCostingMethod.Fifo) {
      return this.i18n.translate('warehouseManagement.costingFifo');
    }
    return this.i18n.translate('warehouseManagement.costingWeighted');
  }

  protected warehouseInitial(row: WarehouseListItemDto): string {
    const name = this.warehouseName(row).trim();
    return name.length ? name.charAt(0) : '?';
  }

  protected openDetails(row: WarehouseListItemDto): void {
    void this.router.navigate(['/app/inventory-warehouses', row.publicId]);
  }

  protected openEdit(row: WarehouseListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/inventory-warehouses', row.publicId, 'edit']);
  }

  protected addWarehouse(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/inventory-warehouses/new');
  }

  protected confirmDelete(row: WarehouseListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('warehouseManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.warehousesApi
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveListError(err)),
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

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.branchFilter.set('');
    this.includeInactive.set(true);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.displayTotalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    if (!this.useClientPaging()) {
      this.requestListLoad();
    }
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  protected statCostingDisplay(): string {
    if (this.statsLoading()) {
      return '—';
    }
    return this.statCostingLabel() ?? this.i18n.translate('warehouseManagement.costingNone');
  }

  private computePrevailingCosting(items: WarehouseListItemDto[]): string | null {
    if (!items.length) {
      return null;
    }
    const counts = new Map<number, number>();
    for (const row of items) {
      counts.set(row.costingMethod, (counts.get(row.costingMethod) ?? 0) + 1);
    }
    let best: number = WarehouseCostingMethod.WeightedAverage;
    let bestCount = 0;
    for (const [method, count] of counts) {
      if (count > bestCount) {
        bestCount = count;
        best = method;
      }
    }
    return this.costingLabel(best);
  }

  private ensureUserThenLoad(): void {
    const loadBranches = () => {
      this.branchLookup.getLookup().subscribe({
        next: (list) => this.branches.set(list),
        error: () => this.branches.set([]),
      });
    };
    const loadWarehouses = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    loadBranches();
    const u = this.auth.user();
    if (u?.permissions?.length) {
      loadWarehouses();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: loadWarehouses,
      error: loadWarehouses,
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

  private buildStatsListQuery(overrides: { includeInactive?: boolean; pageSize?: number } = {}) {
    return {
      pageNumber: 1,
      pageSize: overrides.pageSize ?? 1,
      search: this.searchQuery() || null,
      includeInactive: overrides.includeInactive ?? this.includeInactive(),
    };
  }

  private filterWarehouseStatsItems(items: WarehouseListItemDto[]): WarehouseListItemDto[] {
    let list = items;
    if (!this.includeInactive()) {
      list = list.filter((r) => r.isActive);
    }
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) {
      return list;
    }
    return list.filter((r) => {
      const name = `${r.nameAr} ${r.nameEn} ${r.code}`.toLowerCase();
      return name.includes(q);
    });
  }

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('warehouseManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
