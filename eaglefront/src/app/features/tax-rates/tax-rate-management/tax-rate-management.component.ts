import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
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
import { EMPTY, Subject, forkJoin } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { TaxRateListItemDto } from '../../../core/models/tax-rate.model';
import { TaxApplicationType } from '../../../core/models/tax-rate.model';
import { TaxRatesService } from '../../../core/tax-rates/tax-rates.service';
import { DisplayFormatService } from '../../../core/format/display-format.service';

@Component({
  selector: 'app-tax-rate-management',
  imports: [TranslatePipe,
    AppPaginationNavComponent,
  ],
  templateUrl: './tax-rate-management.component.html',
  styleUrl: './tax-rate-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxRateManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly taxApi = inject(TaxRatesService);
  private readonly displayFormat = inject(DisplayFormatService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly applicationTypeFilter = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<TaxRateListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);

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

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('taxRateManagement.noPermission'), 'tax-rate-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.taxApi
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
        next: (pr) => {
          this.rows.set(pr.items);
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

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.statsLoading.set(true);
          return forkJoin({
            all: this.taxApi.listPaged(this.buildStatsListQuery()),
            active: this.taxApi.listPaged(this.buildStatsListQuery({ includeInactive: false })),
            activeItems: this.taxApi.listPaged({ ...this.buildStatsListQuery({ includeInactive: false }), pageSize: 100 }),
            allItems: this.taxApi.listPaged({ ...this.buildStatsListQuery(), pageSize: 100 }),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ all, active, activeItems, allItems }) => {
          this.statTotal.set(all.totalCount);
          this.statActive.set(active.totalCount);
          const typeFilter = this.applicationTypeFilter();
          const filteredAllItems = typeFilter
            ? allItems.items.filter((r) => r.applicationType === Number(typeFilter))
            : allItems.items;
          const filteredActiveItems = typeFilter
            ? activeItems.items.filter((r) => r.applicationType === Number(typeFilter))
            : activeItems.items;
          const def = filteredAllItems.find((r) => r.isDefault);
          if (def) {
            const name = this.i18n.lang() === 'en' ? def.nameEn : def.nameAr;
            this.statDefaultLabel.set(`${name} (${def.rate}%)`);
          } else {
            this.statDefaultLabel.set(null);
          }
          const rates = filteredActiveItems.map((r) => r.rate).filter((n) => Number.isFinite(n));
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

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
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

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.displayRows();
    if (total === 0) {
      return { from: 0, to: 0, idx: 0, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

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
    return `${this.displayFormat.formatDecimal(rate)}%`;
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

  protected confirmDelete(row: TaxRateListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('taxRateManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.taxApi
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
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
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private buildStatsListQuery(overrides: { includeInactive?: boolean; pageSize?: number } = {}) {
    return {
      pageNumber: 1,
      pageSize: overrides.pageSize ?? 1,
      search: this.searchQuery() || null,
      includeInactive: overrides.includeInactive ?? this.includeInactive(),
    };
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

  protected onApplicationTypeChange(value: string): void {
    this.applicationTypeFilter.set(value);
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
    this.applicationTypeFilter.set('');
    this.includeInactive.set(true);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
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
