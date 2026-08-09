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
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  SequenceResetPolicy,
  type SequenceEntityLookupItem,
  type SequenceListItemDto,
} from '../../../core/models/sequence.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { SequencesService } from '../../../core/sequences/sequences.service';

const CLIENT_FETCH_SIZE = 500;
/** Must match `<colgroup>` / header / body cell count in the list table. */
const SEQUENCE_TABLE_COLUMN_COUNT = 8;

@Component({
  selector: 'app-sequence-management',
  imports: [TranslatePipe],
  templateUrl: './sequence-management.component.html',
  styleUrl: './sequence-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SequenceManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly sequencesApi = inject(SequencesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly tableColumnCount = SEQUENCE_TABLE_COLUMN_COUNT;
  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly entityFilter = signal('');
  protected readonly branchFilter = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<SequenceListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly clientRows = signal<SequenceListItemDto[]>([]);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly entities = signal<SequenceEntityLookupItem[]>([]);

  protected readonly useClientPaging = computed(
    () => this.entityFilter().trim().length > 0 || this.branchFilter().trim().length > 0,
  );

  protected readonly filteredClientRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const entity = this.entityFilter().trim();
    const branch = normalizeGuidString(this.branchFilter().trim());
    let list = this.clientRows();
    if (!this.includeInactive()) {
      list = list.filter((r) => r.isActive);
    }
    if (entity) {
      list = list.filter((r) => r.entityName === entity);
    }
    if (branch) {
      list = list.filter((r) => normalizeGuidString(r.branchPublicId ?? '') === branch);
    }
    if (!q) {
      return list;
    }
    return list.filter((r) => {
      const name = `${r.nameAr} ${r.nameEn} ${r.code} ${r.entityName}`.toLowerCase();
      return name.includes(q);
    });
  });

  protected readonly pageSlice = computed(() => {
    if (this.useClientPaging()) {
      const all = this.filteredClientRows();
      const total = all.length;
      const idx = this.pageIndex();
      const ps = this.pageSize;
      const slice = all.slice(idx * ps, idx * ps + ps);
      if (total === 0) {
        return { from: 0, to: 0, idx, slice };
      }
      return { from: idx * ps + 1, to: Math.min(total, (idx + 1) * ps), idx, slice };
    }
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly displayTotalCount = computed(() =>
    this.useClientPaging() ? this.filteredClientRows().length : this.totalCount(),
  );

  protected readonly displayTotalPages = computed(() => {
    if (this.useClientPaging()) {
      const n = this.filteredClientRows().length;
      return n === 0 ? 0 : Math.ceil(n / this.pageSize);
    }
    return this.totalPages();
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.displayTotalPages();
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('sequenceManagement.noPermission'), 'sequence-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          if (this.useClientPaging()) {
            return this.sequencesApi
              .listPaged({
                pageNumber: 1,
                pageSize: CLIENT_FETCH_SIZE,
                search: this.searchQuery() || null,
                includeInactive: this.includeInactive(),
              })
              .pipe(
                map((pr) => pr.items ?? []),
                catchError(() => of([] as SequenceListItemDto[])),
                finalize(() => this.loading.set(false)),
              );
          }
          return this.sequencesApi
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
        next: (result) => {
          if (this.useClientPaging()) {
            const items = result as SequenceListItemDto[];
            this.clientRows.set(items);
            const total = this.filteredClientRows().length;
            this.totalCount.set(total);
            this.totalPages.set(total === 0 ? 0 : Math.ceil(total / this.pageSize));
            return;
          }
          const pr = result as { items: SequenceListItemDto[]; totalCount: number; totalPages: number };
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.clientRows.set([]);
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
          if (this.useClientPaging()) {
            return this.sequencesApi
              .listPaged({
                pageNumber: 1,
                pageSize: CLIENT_FETCH_SIZE,
                search: this.searchQuery() || null,
                includeInactive: this.includeInactive(),
              })
              .pipe(
                map((pr) => {
                  this.clientRows.set(pr.items ?? []);
                  const filtered = this.filteredClientRows();
                  const active = filtered.filter((r) => r.isActive);
                  return { all: { totalCount: filtered.length }, active: { totalCount: active.length } };
                }),
                catchError(() => of({ all: { totalCount: 0 }, active: { totalCount: 0 } })),
                finalize(() => this.statsLoading.set(false)),
              );
          }
          return forkJoin({
            all: this.sequencesApi.listPaged(this.buildStatsListQuery()),
            active: this.sequencesApi.listPaged(this.buildStatsListQuery({ includeInactive: false })),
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
    return this.auth.hasPermission('Core.Sequence.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Sequence.Edit');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Core.Sequence.Create');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Core.Sequence.Delete');
  }

  protected rowActionsBlocked(row: SequenceListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected trackRow(index: number, row: SequenceListItemDto): string {
    const pid = row.publicId?.trim();
    if (pid) {
      return pid;
    }
    return `${row.code}-${row.entityName}-${index}`;
  }

  protected sequenceName(row: SequenceListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn : row.nameAr;
  }

  protected sequenceNameSecondary(row: SequenceListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameAr : row.nameEn;
  }

  protected entityLabel(entityName: string): string {
    const e = this.entities().find((x) => x.entityName === entityName);
    if (!e) {
      return entityName || '—';
    }
    return this.i18n.lang() === 'en' ? e.nameEn : e.nameAr;
  }

  protected branchLabel(row: SequenceListItemDto): string {
    if (!row.branchPublicId?.trim()) {
      return this.i18n.translate('sequenceManagement.globalBranch');
    }
    const pid = normalizeGuidString(row.branchPublicId);
    let b = this.branches().find((x) => normalizeGuidString(x.publicId) === pid);
    const codeFromRow = row.branchCode?.trim();
    if (!b && codeFromRow) {
      const codeKey = codeFromRow.toUpperCase();
      b = this.branches().find((x) => x.code.trim().toUpperCase() === codeKey);
    }
    if (b) {
      const name = this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
      const code = codeFromRow || b.code;
      return code ? `${name} (${code})` : name;
    }
    if (codeFromRow) {
      return codeFromRow;
    }
    return pid || row.branchPublicId;
  }

  protected resetPolicyLabel(policy: number): string {
    if (policy === SequenceResetPolicy.Yearly) {
      return this.i18n.translate('sequenceManagement.resetYearly');
    }
    if (policy === SequenceResetPolicy.Monthly) {
      return this.i18n.translate('sequenceManagement.resetMonthly');
    }
    return this.i18n.translate('sequenceManagement.resetNone');
  }

  protected resetPolicyClass(policy: number): string {
    if (policy === SequenceResetPolicy.Yearly) {
      return 'sqm-reset-badge--yearly';
    }
    if (policy === SequenceResetPolicy.Monthly) {
      return 'sqm-reset-badge--monthly';
    }
    return 'sqm-reset-badge--none';
  }

  protected formatCurrentValue(value: number): string {
    return new Intl.NumberFormat(this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US').format(value);
  }

  protected statUnavailableDisplay(): string {
    return this.i18n.translate('sequenceManagement.statUnavailable');
  }

  protected openDetails(row: SequenceListItemDto): void {
    void this.router.navigate(['/app/sequences', row.publicId]);
  }

  protected openEdit(row: SequenceListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/sequences', row.publicId, 'edit']);
  }

  protected addSequence(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/sequences/new');
  }

  protected confirmDeactivate(row: SequenceListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('sequenceManagement.confirmDeactivate');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.sequencesApi
      .deactivate(row.publicId)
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

  protected onEntityChange(value: string): void {
    this.entityFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onBranchChange(value: string): void {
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
    this.entityFilter.set('');
    this.branchFilter.set('');
    this.includeInactive.set(true);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.displayTotalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    if (!this.useClientPaging()) {
      this.requestListLoad();
    }
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  private ensureUserThenLoad(): void {
    const loadCatalogs = () => {
      this.branchLookup.getLookup().subscribe({
        next: (list) => this.branches.set(list),
        error: () => this.branches.set([]),
      });
      this.sequencesApi.getEntities().subscribe({
        next: (list) => this.entities.set(list),
        error: () => this.entities.set([]),
      });
    };
    const loadList = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    loadCatalogs();
    const u = this.auth.user();
    if (u?.permissions?.length) {
      loadList();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: loadList,
      error: loadList,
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

  private buildStatsListQuery(overrides: { includeInactive?: boolean } = {}) {
    return {
      pageNumber: 1,
      pageSize: 1,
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
        return this.i18n.translate('sequenceManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
