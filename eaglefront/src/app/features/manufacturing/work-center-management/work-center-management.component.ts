import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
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
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { WorkCenterImportResultDto, WorkCenterListItemDto } from '../../../core/manufacturing/work-center.model';
import {
  authHasWorkCenterCreatePermission,
  authHasWorkCenterDeletePermission,
  authHasWorkCenterEditPermission,
  authHasWorkCenterViewPermission,
} from '../../../core/manufacturing/work-center-permissions';
import { resolveWorkCenterErrorKey } from '../../../core/manufacturing/work-center-error.util';
import { WorkCentersService } from '../../../core/manufacturing/work-centers.service';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';

@Component({
  selector: 'app-work-center-management',
  imports: [TranslatePipe, DecimalPipe,
    AppPaginationNavComponent,
  ],
  templateUrl: './work-center-management.component.html',
  styleUrl: './work-center-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkCenterManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly auth = inject(AuthService);
  private readonly workCentersApi = inject(WorkCentersService);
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
  protected readonly rows = signal<WorkCenterListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly importOpen = signal(false);
  protected readonly importBranchPublicId = signal('');
  protected readonly importFile = signal<File | null>(null);
  protected readonly importBusy = signal(false);
  protected readonly importError = signal<string | null>(null);
  protected readonly importResult = signal<WorkCenterImportResultDto | null>(null);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: this.rows() };
    }
    return {
      from: idx * ps + 1,
      to: Math.min(total, (idx + 1) * ps),
      idx,
      slice: this.rows(),
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingWorkCenterManagement.noPermission'), 'work-center-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const branchId = this.branchFilter().trim();
          return this.workCentersApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              branchPublicId: branchId || null,
              isActive: this.includeInactive() ? null : true,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.totalCount.set(result.totalCount ?? 0);
          this.totalPages.set(result.totalPages ?? 0);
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
          const branchId = this.branchFilter().trim();
          return forkJoin({
            all: this.workCentersApi.listPaged(this.buildStatsListQuery(branchId)),
            active: this.workCentersApi.listPaged(this.buildStatsListQuery(branchId, true)),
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

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasWorkCenterViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasWorkCenterEditPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasWorkCenterCreatePermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasWorkCenterDeletePermission(this.auth);
  }

  protected displayName(row: WorkCenterListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected combinedCostRate(row: WorkCenterListItemDto): string {
    const total = (row.hourlyLaborRate ?? 0) + (row.hourlyOverheadRate ?? 0);
    return this.currencyFormat.format(total);
  }

  protected rowActionsBlocked(row: WorkCenterListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected openEdit(row: WorkCenterListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/work-centers', row.publicId, 'edit']);
  }

  protected addWorkCenter(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/manufacturing/work-centers/new');
  }

  protected openImport(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    this.importError.set(null);
    this.importResult.set(null);
    this.importFile.set(null);
    const branches = this.branches();
    this.importBranchPublicId.set(branches[0]?.publicId ?? '');
    this.importOpen.set(true);
  }

  protected closeImport(): void {
    if (this.importBusy()) {
      return;
    }
    this.importOpen.set(false);
  }

  protected onImportFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.importFile.set(file);
    input.value = '';
  }

  protected downloadTemplate(): void {
    this.workCentersApi
      .downloadImportTemplate()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'work-centers-import-template.xlsx';
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err: unknown) => this.importError.set(this.resolveListError(err)),
      });
  }

  protected submitImport(): void {
    const branchPublicId = normalizeGuidString(this.importBranchPublicId());
    const file = this.importFile();
    if (!branchPublicId) {
      this.importError.set(this.i18n.translate('manufacturingWorkCenterManagement.importBranchRequired'));
      return;
    }
    if (!file) {
      this.importError.set(this.i18n.translate('manufacturingWorkCenterManagement.importFileRequired'));
      return;
    }

    this.importBusy.set(true);
    this.importError.set(null);
    this.workCentersApi
      .importFromFile(branchPublicId, file)
      .pipe(
        finalize(() => this.importBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.importResult.set(result);
          if (result.successCount > 0) {
            this.refreshData();
          }
        },
        error: (err: unknown) => this.importError.set(this.resolveListError(err)),
      });
  }

  protected confirmDelete(row: WorkCenterListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('manufacturingWorkCenterManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.workCentersApi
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

  protected onBranchFilterChange(value: string): void {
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

  private ensureUserThenLoad(): void {
    const load = () => {
      if (!this.hasViewPermission()) {
        return;
      }
      this.branchLookup
        .getLookup()
        .pipe(catchError(() => of([] as BranchLookupItem[])), takeUntilDestroyed(this.destroyRef))
        .subscribe((list) => {
          this.branches.set(list);
          this.refreshData();
        });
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

  private buildStatsListQuery(branchId: string, activeOnly = false) {
    return {
      pageNumber: 1,
      pageSize: 1,
      search: this.searchQuery() || null,
      branchPublicId: branchId || null,
      isActive: activeOnly ? true : this.includeInactive() ? null : true,
    };
  }

  private resolveListError(err: unknown): string {
    const key = resolveWorkCenterErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('manufacturingWorkCenterManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
