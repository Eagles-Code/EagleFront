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
import { EMPTY, Subject, forkJoin } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { TaxRateListItemDto } from '../../../core/models/tax-rate.model';
import { TaxApplicationType } from '../../../core/models/tax-rate.model';
import { TaxRatesService } from '../../../core/tax-rates/tax-rates.service';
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
  selector: 'app-tax-rate-management',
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
  templateUrl: './tax-rate-management.component.html',
  styleUrl: './tax-rate-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxRateManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly taxApi = inject(TaxRatesService);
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

  protected readonly applicationTypeFilter = signal('');
  protected readonly includeInactive = signal(true);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<TaxRateListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<TaxRateListItemDto | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statDefaultLabel = signal<string | null>(null);
  protected readonly statAverage = signal<number | null>(null);

  protected readonly displayRows = computed(() => {
    const filter = this.applicationTypeFilter();
    const all = this.rows();
    if (!filter) {
      return all;
    }
    const type = Number(filter);
    return all.filter((r) => r.applicationType === type);
  });

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'code',
      header: this.i18n.translate('taxRateManagement.colCode'),
      minWidth: '8rem',
    },
    {
      field: 'name',
      header: this.i18n.translate('taxRateManagement.colName'),
      minWidth: '14rem',
    },
    {
      field: 'rate',
      header: this.i18n.translate('taxRateManagement.colRate'),
      minWidth: '8rem',
    },
    {
      field: 'applicationType',
      header: this.i18n.translate('taxRateManagement.colApplicationType'),
      minWidth: '10rem',
    },
    {
      field: 'isDefault',
      header: this.i18n.translate('taxRateManagement.colDefault'),
      minWidth: '6rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('taxRateManagement.colStatus'),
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
          return this.taxApi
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
          return forkJoin({
            all: this.taxApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: true }),
            active: this.taxApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: false }),
            activeItems: this.taxApi.listPaged({ pageNumber: 1, pageSize: 100, includeInactive: false }),
            allItems: this.taxApi.listPaged({ pageNumber: 1, pageSize: 100, includeInactive: true }),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ all, active, activeItems, allItems }) => {
          this.statTotal.set(all.totalCount);
          this.statActive.set(active.totalCount);
          const def = allItems.items.find((r) => r.isDefault);
          if (def) {
            const name = this.i18n.lang() === 'en' ? def.nameEn : def.nameAr;
            this.statDefaultLabel.set(`${name} (${def.rate}%)`);
          } else {
            this.statDefaultLabel.set(null);
          }
          const rates = activeItems.items.map((r) => r.rate).filter((n) => Number.isFinite(n));
          if (rates.length) {
            const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
            this.statAverage.set(Math.round(avg * 10) / 10);
          } else {
            this.statAverage.set(null);
          }
        },
        error: () => {
          this.statTotal.set(null);
          this.statActive.set(null);
          this.statDefaultLabel.set(null);
          this.statAverage.set(null);
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Tax.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Tax.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Core.Tax.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Core.Tax.Delete');
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected rowActionsBlocked(row: TaxRateListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected taxName(row: TaxRateListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected taxNameSecondary(row: TaxRateListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected taxInitial(row: TaxRateListItemDto): string {
    const name = this.taxName(row).trim();
    return name.length ? name.charAt(0) : '?';
  }

  protected formatRate(rate: number): string {
    return `${rate.toFixed(2)}%`;
  }

  protected isInclusive(row: TaxRateListItemDto): boolean {
    return row.applicationType === TaxApplicationType.Inclusive;
  }

  protected openDetails(row: TaxRateListItemDto): void {
    void this.router.navigate(['/app/tax-rates', row.publicId]);
  }

  protected openEdit(row: TaxRateListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/tax-rates', row.publicId, 'edit']);
  }

  protected addTaxRate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/tax-rates/new');
  }

  protected askDelete(row: TaxRateListItemDto): void {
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
    this.taxApi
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
    this.statsRequest.next();
    this.listRequest.next(this.lastLazy);
  }

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('taxRateManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  protected onApplicationTypeChange(value: string): void {
    this.applicationTypeFilter.set(value);
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected refresh(): void {
    this.applicationTypeFilter.set('');
    this.includeInactive.set(true);
    this.listRequest.next({
      ...this.lastLazy,
      first: 0,
      globalFilter: '',
      filters: {},
    });
    this.statsRequest.next();
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  protected defaultStatDisplay(): string {
    if (this.statsLoading()) {
      return '—';
    }
    return this.statDefaultLabel() ?? this.i18n.translate('taxRateManagement.statDefaultEmpty');
  }

  protected averageStatDisplay(): string {
    if (this.statAverage() === null || this.statsLoading()) {
      return '—';
    }
    return `${this.statAverage()}%`;
  }
}
