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
import { EMPTY, Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { PRICE_TYPE_VALUES, PriceType, type PriceListListItemDto } from '../../../core/models/price-list.model';
import { PriceListsService } from '../../../core/price-lists/price-lists.service';
import {
  AppButtonComponent,
  AppDeleteDialogComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppStatusBadgeComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../shared/components';
import { appTableLazyToPageQuery } from '../../../shared/utils/app-table-lazy.util';

@Component({
  selector: 'app-price-list-management',
  imports: [
    TranslatePipe,
    AppListPageComponent,
    AppButtonComponent,
    AppIconButtonComponent,
    AppStatusBadgeComponent,
    AppDeleteDialogComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
  ],
  templateUrl: './price-list-management.component.html',
  styleUrl: './price-list-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListManagementComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly priceTypes = PRICE_TYPE_VALUES;
  private readonly auth = inject(AuthService);
  private readonly priceListsApi = inject(PriceListsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly includeInactive = signal(true);
  protected readonly priceTypeFilter = signal<string>('');
  protected readonly branchFilter = signal<string>('');

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<PriceListListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<PriceListListItemDto | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'code',
      header: this.i18n.translate('priceListManagement.colCode'),
      minWidth: '8rem',
    },
    {
      field: 'nameAr',
      header: this.i18n.translate('priceListManagement.colNameAr'),
      minWidth: '12rem',
    },
    {
      field: 'priceType',
      header: this.i18n.translate('priceListManagement.colType'),
      minWidth: '10rem',
    },
    {
      field: 'branch',
      header: this.i18n.translate('priceListManagement.colBranch'),
      minWidth: '10rem',
    },
    {
      field: 'isDefault',
      header: this.i18n.translate('priceListManagement.colDefault'),
      minWidth: '6rem',
      align: 'center',
    },
    {
      field: 'startDate',
      header: this.i18n.translate('priceListManagement.colStartDate'),
      minWidth: '9rem',
    },
    {
      field: 'endDate',
      header: this.i18n.translate('priceListManagement.colEndDate'),
      minWidth: '9rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('priceListManagement.colStatus'),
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
          const pt = this.priceTypeFilter();
          const bf = this.branchFilter();
          return this.priceListsApi
            .listPaged({
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
              search: page.search || null,
              includeInactive: this.includeInactive(),
              priceType: pt ? (Number(pt) as PriceType) : null,
              branchPublicId: bf || null,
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

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Catalog.PriceList.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Catalog.PriceList.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Catalog.PriceList.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Catalog.PriceList.Delete');
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected rowActionsBlocked(row: PriceListListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected priceTypeLabel(type: PriceType): string {
    return this.i18n.translate(`priceListManagement.priceType.${type}`);
  }

  protected priceTypeBadgeClass(type: PriceType): string {
    switch (type) {
      case PriceType.Retail:
        return 'plm-pill plm-pill--retail';
      case PriceType.Wholesale:
        return 'plm-pill plm-pill--wholesale';
      case PriceType.Offer:
        return 'plm-pill plm-pill--offer';
      case PriceType.Distributor:
        return 'plm-pill plm-pill--distributor';
      case PriceType.SpecialCustomer:
        return 'plm-pill plm-pill--special';
      case PriceType.BranchSpecific:
        return 'plm-pill plm-pill--branch';
      default:
        return 'plm-pill';
    }
  }

  protected branchLabel(row: PriceListListItemDto): string {
    if (!row.branchPublicId) {
      return this.i18n.translate('priceListManagement.branchGlobal');
    }
    const b = this.branches().find((x) => x.publicId === row.branchPublicId);
    if (!b) {
      return this.i18n.translate('priceListManagement.branchUnknown');
    }
    return this.i18n.lang() === 'ar' ? b.nameAr || b.nameEn : b.nameEn || b.nameAr;
  }

  protected formatDate(value: string | null): string {
    if (!value?.trim()) {
      return '—';
    }
    const parts = value.slice(0, 10).split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return value;
  }

  protected openEdit(row: PriceListListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/products/price-lists', row.publicId, 'edit']);
  }

  protected addPriceList(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/products/price-lists/new');
  }

  protected askDelete(row: PriceListListItemDto): void {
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
    this.priceListsApi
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

  protected onPriceTypeFilterChange(value: string): void {
    this.priceTypeFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onBranchFilterChange(value: string): void {
    this.branchFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected refresh(): void {
    this.priceTypeFilter.set('');
    this.branchFilter.set('');
    this.includeInactive.set(true);
    this.listRequest.next({
      ...this.lastLazy,
      first: 0,
      globalFilter: '',
      filters: {},
    });
  }

  private ensureUserThenLoad(): void {
    const load = () => {
      if (this.hasViewPermission()) {
        this.loadBranches();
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

  private loadBranches(): void {
    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.branches.set(items ?? []),
        error: () => this.branches.set([]),
      });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next(this.lastLazy);
  }

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('priceListManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
