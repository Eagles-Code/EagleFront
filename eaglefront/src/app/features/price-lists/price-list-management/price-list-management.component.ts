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

@Component({
  selector: 'app-price-list-management',
  imports: [TranslatePipe],
  templateUrl: './price-list-management.component.html',
  styleUrl: './price-list-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  protected readonly priceTypes = PRICE_TYPE_VALUES;
  private readonly auth = inject(AuthService);
  private readonly priceListsApi = inject(PriceListsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly priceTypeFilter = signal<string>('');
  protected readonly branchFilter = signal<string>('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);  protected readonly rows = signal<PriceListListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);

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

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('priceListManagement.noPermission'), 'price-list-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);          const pt = this.priceTypeFilter();
          const bf = this.branchFilter();
          return this.priceListsApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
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
          this.totalPages.set(result.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveListError(err));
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

  protected confirmDelete(row: PriceListListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('priceListManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.priceListsApi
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
      this.requestListLoad();
    }, 350);
  }

  protected onPriceTypeFilterChange(value: string): void {
    this.priceTypeFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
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
    this.priceTypeFilter.set('');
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
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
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
