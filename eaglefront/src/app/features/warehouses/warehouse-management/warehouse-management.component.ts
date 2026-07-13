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
  selector: 'app-warehouse-management',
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
  templateUrl: './warehouse-management.component.html',
  styleUrl: './warehouse-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly branchLookup = inject(BranchLookupService);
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

  protected readonly branchFilter = signal('');
  protected readonly includeInactive = signal(true);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<WarehouseListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<WarehouseListItemDto | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statBranches = signal<number | null>(null);
  protected readonly statCostingLabel = signal<string | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'code',
      header: this.i18n.translate('warehouseManagement.colCode'),
      minWidth: '8rem',
    },
    {
      field: 'name',
      header: this.i18n.translate('warehouseManagement.colName'),
      minWidth: '14rem',
    },
    {
      field: 'branchPublicId',
      header: this.i18n.translate('warehouseManagement.colBranch'),
      minWidth: '12rem',
    },
    {
      field: 'costingMethod',
      header: this.i18n.translate('warehouseManagement.colCosting'),
      minWidth: '10rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('warehouseManagement.colStatus'),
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
          const branch = this.branchFilter().trim();
          if (branch) {
            return this.warehousesApi
              .listByBranchLookup({
                branchPublicId: branch,
                includeInactive: this.includeInactive(),
              })
              .pipe(
                map((items) => {
                  const q = page.search.toLowerCase();
                  let list = items as WarehouseListItemDto[];
                  if (!this.includeInactive()) {
                    list = list.filter((r) => r.isActive);
                  }
                  if (q) {
                    list = list.filter((r) => {
                      const name = `${r.nameAr} ${r.nameEn} ${r.code}`.toLowerCase();
                      return name.includes(q);
                    });
                  }
                  const slice = list.slice(event.first, event.first + page.pageSize);
                  return { items: slice, totalCount: list.length };
                }),
                catchError(() => of({ items: [] as WarehouseListItemDto[], totalCount: 0 })),
                finalize(() => this.loading.set(false)),
              );
          }
          return this.warehousesApi
            .listPaged({
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
              search: page.search || null,
              includeInactive: this.includeInactive(),
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.totalCount.set(result.totalCount ?? 0);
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
          return forkJoin({
            all: this.warehousesApi.listPaged({
              pageNumber: 1,
              pageSize: 1,
              includeInactive: true,
            }),
            active: this.warehousesApi.listPaged({
              pageNumber: 1,
              pageSize: 1,
              includeInactive: false,
            }),
            sample: this.warehousesApi.listPaged({
              pageNumber: 1,
              pageSize: 100,
              includeInactive: true,
            }),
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

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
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

  protected askDelete(row: WarehouseListItemDto): void {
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
    this.warehousesApi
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

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected refresh(): void {
    this.branchFilter.set('');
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
        return this.i18n.translate('warehouseManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
