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
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { BrandsService } from '../../../core/brands/brands.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BrandListItemDto } from '../../../core/models/brand.model';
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
  selector: 'app-brand-management',
  imports: [
    TranslatePipe,
    AppListPageComponent,
    AppButtonComponent,
    AppIconButtonComponent,
    AppStatisticCardComponent,
    AppStatusBadgeComponent,
    AppDeleteDialogComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
  ],
  templateUrl: './brand-management.component.html',
  styleUrl: './brand-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly brandsApi = inject(BrandsService);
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

  protected readonly includeInactive = signal(true);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<BrandListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<BrandListItemDto | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'logoUrl',
      header: this.i18n.translate('brandManagement.colLogo'),
      minWidth: '5rem',
    },
    {
      field: 'code',
      header: this.i18n.translate('brandManagement.colCode'),
      minWidth: '8rem',
    },
    {
      field: 'nameAr',
      header: this.i18n.translate('brandManagement.colNameAr'),
      minWidth: '12rem',
    },
    {
      field: 'nameEn',
      header: this.i18n.translate('brandManagement.colNameEn'),
      minWidth: '12rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('brandManagement.colStatus'),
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
          return this.brandsApi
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
            all: this.brandsApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: true }),
            active: this.brandsApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: false }),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ all, active }) => {
          this.statTotal.set(all.totalCount);
          this.statActive.set(active.totalCount);
        },
        error: () => {
          this.statTotal.set(null);
          this.statActive.set(null);
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Catalog.Brand.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Catalog.Brand.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Catalog.Brand.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Catalog.Brand.Delete');
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected rowActionsBlocked(row: BrandListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected logoSrc(row: BrandListItemDto): string | null {
    const url = row.logoUrl?.trim();
    if (!url) {
      return null;
    }
    if (/^https?:\/\//i.test(url)) {
      return url;
    }
    const base = environment.apiBaseUrl.replace(/\/$/, '');
    const path = url.startsWith('/') ? url : `/${url}`;
    return `${base}${path}`;
  }

  protected openEdit(row: BrandListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/products/brands', row.publicId, 'edit']);
  }

  protected addBrand(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/products/brands/new');
  }

  protected askDelete(row: BrandListItemDto): void {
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
    this.brandsApi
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

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
    this.requestStats();
  }

  protected refresh(): void {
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

  private ensureUserThenLoad(): void {
    const loadBrands = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      loadBrands();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: loadBrands,
      error: loadBrands,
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
        return this.i18n.translate('brandManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
