import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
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
import { EMPTY, Subject } from 'rxjs';
import { finalize, map, switchMap } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { CategoriesService } from '../../../core/categories/categories.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CategoryTreeNodeDto } from '../../../core/models/category.model';

interface CategoryTreeRow extends CategoryTreeNodeDto {
  depth: number;
  childCount: number;
}

function flattenCategoryTree(nodes: CategoryTreeNodeDto[], depth = 0): CategoryTreeRow[] {
  return nodes.flatMap((node) => [
    { ...node, depth, childCount: node.children.length },
    ...flattenCategoryTree(node.children, depth + 1),
  ]);
}

@Component({
  selector: 'app-category-management',
  imports: [TranslatePipe],
  templateUrl: './category-management.component.html',
  styleUrl: './category-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly treeRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<CategoryTreeRow[]>([]);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);
  protected readonly statLevels = signal<number | null>(null);

  protected readonly filteredRows = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const rows = this.rows();
    if (!query) {
      return rows;
    }
    return rows.filter((row) =>
      [row.code, row.nameAr, row.nameEn].some((value) => value.toLowerCase().includes(query)),
    );
  });

  protected readonly totalCount = computed(() => this.filteredRows().length);

  protected readonly totalPages = computed(() => {
    const total = this.totalCount();
    return total > 0 ? Math.ceil(total / this.pageSize) : 0;
  });

  protected readonly pageSlice = computed(() => {
    const rows = this.filteredRows();
    const total = rows.length;
    const maxIdx = Math.max(0, Math.ceil(total / this.pageSize) - 1);
    const idx = Math.min(this.pageIndex(), maxIdx);
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: [] as CategoryTreeRow[] };
    }
    const from = idx * this.pageSize;
    const to = Math.min(total, from + this.pageSize);
    return {
      from: from + 1,
      to,
      idx,
      slice: rows.slice(from, to),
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
        toastPermissionWarning(this.toast, this.i18n.translate('categoryManagement.noPermission'), 'category-management-perm-0');
      }
    });

    this.treeRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.categoriesApi
            .tree({ includeInactive: this.includeInactive() })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (tree) => {
          this.rows.set(flattenCategoryTree(tree));
          this.clampPageIndex();
        },
        error: (err: unknown) => {
          this.rows.set([]);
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
          return this.categoriesApi.tree({ includeInactive: this.includeInactive() }).pipe(
            map((tree) => {
              let rows = flattenCategoryTree(tree);
              const q = this.searchQuery().trim().toLowerCase();
              if (q) {
                rows = rows.filter((row) =>
                  [row.code, row.nameAr, row.nameEn].some((value) => value.toLowerCase().includes(q)),
                );
              }
              const activeRows = rows.filter((row) => row.isActive);
              return {
                statTotal: rows.length,
                statActive: activeRows.length,
                statLevels: rows.length ? Math.max(...rows.map((row) => row.depth)) + 1 : 0,
              };
            }),
            finalize(() => this.statsLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ statTotal, statActive, statLevels }) => {
          this.statTotal.set(statTotal);
          this.statActive.set(statActive);
          this.statLevels.set(statLevels);
        },
        error: () => {
          this.statTotal.set(null);
          this.statActive.set(null);
          this.statLevels.set(null);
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
    return this.auth.hasPermission('Catalog.Category.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Catalog.Category.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Catalog.Category.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Catalog.Category.Delete');
  }

  protected categoryName(row: CategoryTreeRow): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected categoryNameSecondary(row: CategoryTreeRow): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected rowActionsBlocked(row: CategoryTreeRow): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected logoSrc(row: CategoryTreeRow): string | null {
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

  protected openEdit(row: CategoryTreeRow): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/products/categories', row.publicId, 'edit']);
  }

  protected addCategory(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/products/categories/new');
  }

  protected confirmDelete(row: CategoryTreeRow): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('categoryManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.categoriesApi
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
      this.clampPageIndex();
      this.requestStats();
    }, 350);
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.includeInactive.set(true);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  private ensureUserThenLoad(): void {
    const loadCategories = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      loadCategories();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: loadCategories,
      error: loadCategories,
    });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.requestStats();
    this.requestTreeLoad();
  }

  private requestTreeLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.treeRequest.next();
  }

  private requestStats(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.statsRequest.next();
  }

  private clampPageIndex(): void {
    const max = Math.max(0, this.totalPages() - 1);
    if (this.pageIndex() > max) {
      this.pageIndex.set(max);
    }
  }

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('categoryManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
