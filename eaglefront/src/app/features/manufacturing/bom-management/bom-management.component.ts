import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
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
import { Router, ActivatedRoute } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { BomStatus, BomType, type BomListItemDto, type BomStatusValue, type BomTypeValue } from '../../../core/manufacturing/bom.model';
import {
  authHasBomApprovePermission,
  authHasBomCreatePermission,
  authHasBomDeletePermission,
  authHasBomEditPermission,
  authHasBomViewPermission,
} from '../../../core/manufacturing/bom-permissions';
import { resolveBomErrorKey } from '../../../core/manufacturing/bom-error.util';
import { BomsService } from '../../../core/manufacturing/boms.service';
import { ProductsService } from '../../../core/products/products.service';
import type { ProductLookupItem } from '../../../core/models/product.model';

@Component({
  selector: 'app-bom-management',
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './bom-management.component.html',
  styleUrl: './bom-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BomManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly bomsApi = inject(BomsService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly isRoutingHub = signal(false);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly BomStatus = BomStatus;
  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly productFilter = signal('');
  protected readonly statusFilter = signal<string>('');
  protected readonly bomTypeFilter = signal<string>('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<BomListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statApproved = signal<number | null>(null);
  protected readonly statDraft = signal<number | null>(null);

  protected readonly products = signal<ProductLookupItem[]>([]);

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
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingBomManagement.noPermission'), 'bom-management-perm-0');
      }
    });

    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.isRoutingHub.set(data['routingHub'] === true);
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.bomsApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              productPublicId: this.productFilter().trim() || null,
              status: this.parseStatusFilter(),
              bomType: this.parseBomTypeFilter(),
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
          const appliedStatus = this.parseStatusFilter();
          const statsQueries: {
            all?: ReturnType<BomsService['listPaged']>;
            approved?: ReturnType<BomsService['listPaged']>;
            draft?: ReturnType<BomsService['listPaged']>;
          } = {
            all: this.bomsApi.listPaged(this.buildStatsListQuery()),
          };
          if (appliedStatus === null || appliedStatus === BomStatus.Approved) {
            statsQueries.approved = this.bomsApi.listPaged(this.buildStatsListQuery(BomStatus.Approved));
          }
          if (appliedStatus === null || appliedStatus === BomStatus.Draft) {
            statsQueries.draft = this.bomsApi.listPaged(this.buildStatsListQuery(BomStatus.Draft));
          }
          return forkJoin(statsQueries).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (counts) => {
          this.statTotal.set(counts.all?.totalCount ?? 0);
          this.statApproved.set(counts.approved?.totalCount ?? 0);
          this.statDraft.set(counts.draft?.totalCount ?? 0);
        },
        error: () => {
          this.statTotal.set(null);
          this.statApproved.set(null);
          this.statDraft.set(null);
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
    return authHasBomViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasBomEditPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasBomCreatePermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasBomDeletePermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasBomApprovePermission(this.auth);
  }

  protected displayProductName(row: BomListItemDto): string {
    const name = this.i18n.lang() === 'en' ? row.productNameEn : row.productNameAr;
    return row.productCode ? `${row.productCode} — ${name}` : name;
  }

  protected statusLabelKey(status: number): string {
    if (status === BomStatus.Approved) {
      return 'manufacturingBomManagement.statusApproved';
    }
    if (status === BomStatus.Obsolete) {
      return 'manufacturingBomManagement.statusObsolete';
    }
    return 'manufacturingBomManagement.statusDraft';
  }

  protected bomTypeLabelKey(type: number): string {
    return type === BomType.Kit
      ? 'manufacturingBomManagement.typeKit'
      : 'manufacturingBomManagement.typeProduction';
  }

  protected isDraft(row: BomListItemDto): boolean {
    return row.status === BomStatus.Draft;
  }

  protected rowActionsBlocked(row: BomListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected openView(row: BomListItemDto): void {
    void this.router.navigate(['/app/manufacturing/boms', row.publicId]);
  }

  protected openEdit(row: BomListItemDto): void {
    if (!this.hasEditPermission() || !this.isDraft(row)) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/boms', row.publicId, 'edit']);
  }

  protected openRouting(row: BomListItemDto): void {
    void this.router.navigate(['/app/manufacturing/boms', row.publicId, 'routing']);
  }

  protected addBom(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/manufacturing/boms/new');
  }

  protected confirmDelete(row: BomListItemDto): void {
    if (!this.hasDeletePermission() || !this.isDraft(row)) {
      return;
    }
    const msg = this.i18n.translate('manufacturingBomManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.bomsApi
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveListError(err)),
      });
  }

  protected confirmApprove(row: BomListItemDto): void {
    if (!this.hasApprovePermission() || !this.isDraft(row)) {
      return;
    }
    const msg = this.i18n.translate('manufacturingBomManagement.confirmApprove');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.bomsApi
      .approve(row.publicId)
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

  protected onProductFilterChange(value: string): void {
    this.productFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onStatusFilterChange(value: string): void {
    this.statusFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onBomTypeFilterChange(value: string): void {
    this.bomTypeFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.productFilter.set('');
    this.statusFilter.set('');
    this.bomTypeFilter.set('');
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

  private parseStatusFilter(): BomStatusValue | null {
    const v = this.statusFilter().trim();
    if (!v) {
      return null;
    }
    const n = Number(v);
    if (n === BomStatus.Draft || n === BomStatus.Approved || n === BomStatus.Obsolete) {
      return n as BomStatusValue;
    }
    return null;
  }

  private parseBomTypeFilter(): BomTypeValue | null {
    const v = this.bomTypeFilter().trim();
    if (!v) {
      return null;
    }
    const n = Number(v);
    if (n === BomType.Production || n === BomType.Kit) {
      return n as BomTypeValue;
    }
    return null;
  }

  private ensureUserThenLoad(): void {
    const load = () => {
      if (!this.hasViewPermission()) {
        return;
      }
      this.productsApi
        .lookup()
        .pipe(catchError(() => of([] as ProductLookupItem[])), takeUntilDestroyed(this.destroyRef))
        .subscribe((list) => {
          this.products.set(list);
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

  private buildStatsListQuery(statusOverride?: BomStatusValue) {
    return {
      pageNumber: 1,
      pageSize: 1,
      search: this.searchQuery() || null,
      productPublicId: this.productFilter().trim() || null,
      status: statusOverride ?? this.parseStatusFilter(),
      bomType: this.parseBomTypeFilter(),
    };
  }

  private resolveListError(err: unknown): string {
    const key = resolveBomErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('manufacturingBomManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
