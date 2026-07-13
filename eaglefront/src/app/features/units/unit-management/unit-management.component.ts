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
import { AuthService } from '../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { UnitListItemDto } from '../../../core/models/unit.model';
import { UnitsService } from '../../../core/units/units.service';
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
  selector: 'app-unit-management',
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
  templateUrl: './unit-management.component.html',
  styleUrl: './unit-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnitManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly unitsApi = inject(UnitsService);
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
  protected readonly rows = signal<UnitListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<UnitListItemDto | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'code',
      header: this.i18n.translate('unitManagement.colCode'),
      minWidth: '8rem',
    },
    {
      field: 'nameAr',
      header: this.i18n.translate('unitManagement.colNameAr'),
      minWidth: '12rem',
    },
    {
      field: 'nameEn',
      header: this.i18n.translate('unitManagement.colNameEn'),
      minWidth: '12rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('unitManagement.colStatus'),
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
          return this.unitsApi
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
            all: this.unitsApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: true }),
            active: this.unitsApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: false }),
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
    return this.auth.hasPermission('Catalog.Unit.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Catalog.Unit.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Catalog.Unit.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Catalog.Unit.Delete');
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected unitName(row: UnitListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected unitNameSecondary(row: UnitListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected rowActionsBlocked(row: UnitListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected openEdit(row: UnitListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/products/units', row.publicId, 'edit']);
  }

  protected addUnit(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/products/units/new');
  }

  protected askDelete(row: UnitListItemDto): void {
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
    this.unitsApi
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
    const loadUnits = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      loadUnits();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: loadUnits,
      error: loadUnits,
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
        return this.i18n.translate('unitManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
