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
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import {
  PUBLIC_HOLIDAY_PERMISSIONS,
  authHasPublicHolidayPermission,
} from '../../../core/hr/public-holiday-permissions';
import { PublicHolidaysService } from '../../../core/hr/public-holidays.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { PublicHolidayListItemDto } from '../../../core/models/public-holiday.model';
import {
  publicHolidayDisplayName,
  publicHolidayPeriodLabel,
  publicHolidayScopeLabel,
  resolvePublicHolidayListError,
} from '../public-holiday.util';

@Component({
  selector: 'app-public-holiday-management',
  imports: [TranslatePipe],
  templateUrl: './public-holiday-management.component.html',
  styleUrls: ['../leave-type-management/leave-type-management.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicHolidayManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PublicHolidaysService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly currentYear = new Date().getFullYear();
  private readonly yearRangePast = 30;
  private readonly yearRangeFuture = 15;
  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly yearFilter = signal(this.currentYear);
  protected readonly branchFilter = signal('');
  protected readonly includeInactive = signal(false);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);  protected readonly rows = signal<PublicHolidayListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly apiHasNoRows = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly yearOptions = computed(() => {
    const start = this.currentYear - this.yearRangePast;
    const end = this.currentYear + this.yearRangeFuture;
    const years: number[] = [];
    for (let y = end; y >= start; y--) {
      years.push(y);
    }
    return years;
  });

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
    return n > 0 ? Array.from({ length: n }, (_, i) => i + 1) : [];
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('publicHolidayManagement.noPermission'), 'public-holiday-management-perm-0');
      }
    });

    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.branches.set(items ?? []),
        error: () => this.branches.set([]),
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
              branchPublicId: this.branchFilter() || null,
              year: this.yearFilter(),
              includeInactive: this.includeInactive(),
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          const apiTotal = pr.totalCount ?? 0;
          this.apiHasNoRows.set(apiTotal === 0);
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.apiHasNoRows.set(false);
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolvePublicHolidayListError(err, this.i18n));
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
    return authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.create);
  }

  protected hasEditPermission(): boolean {
    return authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.edit);
  }

  protected hasDeletePermission(): boolean {
    return authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.delete);
  }

  protected rowActionsBlocked(row: PublicHolidayListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected displayName(row: PublicHolidayListItemDto): string {
    return publicHolidayDisplayName(row, this.i18n.lang());
  }

  protected periodLabel(row: PublicHolidayListItemDto): string {
    return publicHolidayPeriodLabel(row, this.i18n.lang());
  }

  protected scopeLabel(row: PublicHolidayListItemDto): string {
    return publicHolidayScopeLabel(row, this.i18n);
  }

  protected paidLabel(row: PublicHolidayListItemDto): string {
    return row.isPaid
      ? this.i18n.translate('publicHolidayManagement.paidYes')
      : this.i18n.translate('publicHolidayManagement.paidNo');
  }

  protected activeLabel(row: PublicHolidayListItemDto): string {
    return row.isActive
      ? this.i18n.translate('publicHolidayManagement.activeYes')
      : this.i18n.translate('publicHolidayManagement.activeNo');
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/hr/public-holidays/new');
  }

  protected openDetails(row: PublicHolidayListItemDto): void {
    void this.router.navigate(['/app/hr/public-holidays', row.publicId]);
  }

  protected openEdit(row: PublicHolidayListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/hr/public-holidays', row.publicId, 'edit']);
  }

  protected confirmDelete(row: PublicHolidayListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('publicHolidayManagement.confirmDelete'))) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolvePublicHolidayListError(err, this.i18n)),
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

  protected onYearChange(value: string): void {
    this.yearFilter.set(Number(value) || this.currentYear);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.branchFilter.set('');
    this.yearFilter.set(this.currentYear);
    this.includeInactive.set(false);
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
