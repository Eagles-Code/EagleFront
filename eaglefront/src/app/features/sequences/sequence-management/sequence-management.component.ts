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

const CLIENT_FETCH_SIZE = 500;

@Component({
  selector: 'app-sequence-management',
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
  templateUrl: './sequence-management.component.html',
  styleUrl: './sequence-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SequenceManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly sequencesApi = inject(SequencesService);
  private readonly branchLookup = inject(BranchLookupService);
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

  protected readonly entityFilter = signal('');
  protected readonly branchFilter = signal('');
  protected readonly includeInactive = signal(true);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<SequenceListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<SequenceListItemDto | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly entities = signal<SequenceEntityLookupItem[]>([]);

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'code',
      header: this.i18n.translate('sequenceManagement.colCode'),
      minWidth: '8rem',
    },
    {
      field: 'name',
      header: this.i18n.translate('sequenceManagement.colName'),
      minWidth: '14rem',
    },
    {
      field: 'entityName',
      header: this.i18n.translate('sequenceManagement.colEntity'),
      minWidth: '10rem',
    },
    {
      field: 'branch',
      header: this.i18n.translate('sequenceManagement.colBranch'),
      minWidth: '10rem',
    },
    {
      field: 'currentValue',
      header: this.i18n.translate('sequenceManagement.colCurrentValue'),
      minWidth: '8rem',
    },
    {
      field: 'resetPolicy',
      header: this.i18n.translate('sequenceManagement.colResetPolicy'),
      minWidth: '9rem',
    },
    {
      field: 'isActive',
      header: this.i18n.translate('sequenceManagement.colStatus'),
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
          const useClient =
            this.entityFilter().trim().length > 0 || this.branchFilter().trim().length > 0;
          if (useClient) {
            return this.sequencesApi
              .listPaged({
                pageNumber: 1,
                pageSize: CLIENT_FETCH_SIZE,
                search: page.search || null,
                includeInactive: this.includeInactive(),
              })
              .pipe(
                map((pr) => {
                  const list = this.filterClientRows(pr.items ?? [], page.search);
                  const slice = list.slice(event.first, event.first + page.pageSize);
                  return { items: slice, totalCount: list.length };
                }),
                catchError(() => of({ items: [] as SequenceListItemDto[], totalCount: 0 })),
                finalize(() => this.loading.set(false)),
              );
          }
          return this.sequencesApi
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
            all: this.sequencesApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: true }),
            active: this.sequencesApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: false }),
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

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected rowActionsBlocked(row: SequenceListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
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

  protected askDelete(row: SequenceListItemDto): void {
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
    this.sequencesApi
      .deactivate(row.publicId)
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

  protected onEntityChange(value: string): void {
    this.entityFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected refresh(): void {
    this.entityFilter.set('');
    this.branchFilter.set('');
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

  private filterClientRows(items: SequenceListItemDto[], search: string): SequenceListItemDto[] {
    const q = search.trim().toLowerCase();
    const entity = this.entityFilter().trim();
    const branch = normalizeGuidString(this.branchFilter().trim());
    let list = items;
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
        return this.i18n.translate('sequenceManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
