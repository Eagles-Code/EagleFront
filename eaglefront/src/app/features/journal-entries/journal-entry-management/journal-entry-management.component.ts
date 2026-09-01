import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { DecimalFormatPipe } from '../../../core/currency';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, forkJoin, of } from 'rxjs';
import { finalize, map, switchMap } from 'rxjs/operators';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { JournalEntriesService } from '../../../core/accounting/journal-entries.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  JournalEntryStatus,
  JournalEntryPurpose,
  type JournalEntryListItemDto,
} from '../../../core/models/journal-entry.model';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import {
  branchLookupLabel,
  canReverseJournalEntry,
  formatJournalEntryApiError,
  formatJournalEntryDate,
  journalEntryPurposeLabelKey,
  journalEntryStatusKey,
  toApiDateTime,
  todayInputDateValue,
} from '../journal-entry.utils';

@Component({
  selector: 'app-journal-entry-management',
  imports: [DecimalPipe, FormsModule, TranslatePipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  
    DecimalFormatPipe,
  ],
  templateUrl: './journal-entry-management.component.html',
  styleUrl: './journal-entry-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JournalEntryManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly journalApi = inject(JournalEntriesService);
  private readonly branchLookupApi = inject(BranchLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();

  protected readonly JournalEntryStatus = JournalEntryStatus;
  protected readonly JournalEntryPurpose = JournalEntryPurpose;
  protected readonly canReverseJournalEntry = canReverseJournalEntry;
  protected readonly tablePageSize = 10;
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly tableRows = signal<JournalEntryListItemDto[]>([]);
  protected readonly listTotalCount = signal(0);
  protected readonly listTotalPages = signal(0);
  protected readonly draftCount = signal(0);
  protected readonly postedCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly filterBranchId = signal('');
  protected readonly filterStatus = signal('');
  protected readonly filterFrom = signal('');
  protected readonly filterTo = signal('');

  protected readonly appliedBranchId = signal('');
  protected readonly appliedStatus = signal<JournalEntryStatus | ''>('');
  protected readonly appliedFrom = signal('');
  protected readonly appliedTo = signal('');

  protected readonly lang = this.i18n.lang;

  protected readonly pageSlice = computed(() => {
    const total = this.listTotalCount();
    const idx = this.pageIndex();
    const ps = this.tablePageSize;
    const slice = this.tableRows();
    if (total === 0) {
      return { from: 0, to: 0, idx: 0, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly branchMap = computed(() => {
    const map = new Map<string, BranchLookupItem>();
    for (const b of this.branches()) {
      map.set(b.publicId, b);
    }
    return map;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('journalEntryManagement.noPermission'), 'journal-entry-management-perm-0');
      }
      if (!this.hasBranchContext()) {
        toastPermissionWarning(this.toast, this.i18n.translate('journalEntryManagement.noBranch'), 'journal-entry-management-perm-1');
      }
      if (this.needsRelogin()) {
        toastPermissionWarning(this.toast, this.i18n.translate('journalEntryManagement.staleSessionRelogin'), 'journal-entry-management-perm-2');
      }
    });

    this.branchLookupApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.branches.set(items),
        error: () => this.branches.set([]),
      });

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          if (this.auth.needsReloginForApiPermission(JOURNAL_ENTRY_PERMISSIONS.view)) {
            this.error.set(this.i18n.translate('journalEntryManagement.staleSessionRelogin'));
            return EMPTY;
          }
          const branchId = this.resolvedBranchFilter();
          if (!branchId) {
            this.draftCount.set(0);
            this.postedCount.set(0);
            return EMPTY;
          }
          this.statsLoading.set(true);
          const appliedStatus = this.appliedStatus();
          const statsQueries: {
            drafts?: ReturnType<JournalEntriesService['listPaged']>;
            posted?: ReturnType<JournalEntriesService['listPaged']>;
          } = {};
          if (appliedStatus === '' || appliedStatus === JournalEntryStatus.Draft) {
            statsQueries.drafts = this.journalApi.listPaged(this.buildStatsListQuery(branchId, JournalEntryStatus.Draft));
          }
          if (appliedStatus === '' || appliedStatus === JournalEntryStatus.Posted) {
            statsQueries.posted = this.journalApi.listPaged(this.buildStatsListQuery(branchId, JournalEntryStatus.Posted));
          }
          if (!statsQueries.drafts && !statsQueries.posted) {
            this.draftCount.set(0);
            this.postedCount.set(0);
            return EMPTY;
          }
          return forkJoin(statsQueries).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (counts) => {
          this.draftCount.set(counts.drafts?.totalCount ?? 0);
          this.postedCount.set(counts.posted?.totalCount ?? 0);
        },
        error: () => {
          this.draftCount.set(0);
          this.postedCount.set(0);
        },
      });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          if (this.auth.needsReloginForApiPermission(JOURNAL_ENTRY_PERMISSIONS.view)) {
            this.error.set(this.i18n.translate('journalEntryManagement.staleSessionRelogin'));
            this.tableRows.set([]);
            this.listTotalCount.set(0);
            this.listTotalPages.set(0);
            return EMPTY;
          }
          const branchId = this.resolvedBranchFilter();
          if (!branchId) {
            this.tableRows.set([]);
            this.listTotalCount.set(0);
            this.listTotalPages.set(0);
            return EMPTY;
          }
          this.loading.set(true);
          const status = this.appliedStatus();
          return this.journalApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.tablePageSize,
              branchPublicId: branchId,
              status: status === '' ? undefined : status,
              fromDate: this.appliedFrom() || undefined,
              toDate: this.appliedTo() || undefined,
              sortBy: 'EntryDate',
              descending: true,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (page) => {
          this.tableRows.set(page.items);
          this.listTotalCount.set(page.totalCount);
          this.listTotalPages.set(page.totalPages);
        },
        error: (err) => this.error.set(this.formatError(err)),
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.create);
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.edit);
  }

  protected needsRelogin(): boolean {
    return this.auth.needsReloginForApiPermission(JOURNAL_ENTRY_PERMISSIONS.view);
  }

  protected hasBranchContext(): boolean {
    return !!this.resolvedBranchFilter();
  }

  protected branchName(branchPublicId: string): string {
    return branchLookupLabel(this.branchMap().get(branchPublicId), this.lang());
  }

  protected formatDate(iso: string): string {
    return formatJournalEntryDate(iso, this.lang());
  }

  protected statusLabel(status: JournalEntryStatus): string {
    return this.i18n.translate(journalEntryStatusKey(status));
  }

  protected entryPurposeLabel(purpose: JournalEntryPurpose): string {
    const key = journalEntryPurposeLabelKey(purpose);
    return key ? this.i18n.translate(key) : '';
  }

  protected statusClass(status: JournalEntryStatus): string {
    switch (status) {
      case JournalEntryStatus.Draft:
        return 'jem-badge--draft';
      case JournalEntryStatus.Posted:
        return 'jem-badge--posted';
      case JournalEntryStatus.Reversed:
        return 'jem-badge--reversed';
      case JournalEntryStatus.Cancelled:
        return 'jem-badge--cancelled';
      default:
        return '';
    }
  }

  protected openCreate(): void {
    void this.router.navigate(['/app/journal-entries/new']);
  }

  protected openDetails(publicId: string): void {
    void this.router.navigate(['/app/journal-entries', publicId]);
  }

  protected openEdit(publicId: string): void {
    void this.router.navigate(['/app/journal-entries', publicId, 'edit']);
  }

  protected applyFilters(): void {
    this.appliedBranchId.set(this.filterBranchId());
    const st = this.filterStatus();
    this.appliedStatus.set(st === '' ? '' : (Number(st) as JournalEntryStatus));
    this.appliedFrom.set(this.filterFrom());
    this.appliedTo.set(this.filterTo());
    this.pageIndex.set(0);
    this.reloadAll();
  }

  protected resetFilters(): void {
    const tokenBranch = this.tokenStore.getBranchPublicId() ?? '';
    this.filterBranchId.set(tokenBranch);
    this.filterStatus.set('');
    this.filterFrom.set('');
    this.filterTo.set('');
    this.appliedBranchId.set(tokenBranch);
    this.appliedStatus.set('');
    this.appliedFrom.set('');
    this.appliedTo.set('');
    this.pageIndex.set(0);
    this.reloadAll();
  }

  protected goPage(index: number): void {
    if (index < 0 || index >= this.listTotalPages()) {
      return;
    }
    this.pageIndex.set(index);
    this.listRequest.next();
  }

  protected postRow(row: JournalEntryListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.hasEditPermission()) {
      return;
    }
    if (!confirm(this.i18n.translate('journalEntryManagement.confirmPost'))) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.journalApi
      .post(row.publicId)
      .pipe(
        map(() => true),
        catchError((err) => {
          this.error.set(this.formatError(err));
          return of(false);
        }),
        finalize(() => this.rowBusyPublicId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((posted) => {
        if (posted) {
          this.reloadAll();
        }
      });
  }

  protected reverseRow(row: JournalEntryListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.hasEditPermission() || !canReverseJournalEntry(row)) {
      return;
    }
    if (!confirm(this.i18n.translate('journalEntryManagement.confirmReverse'))) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.journalApi
      .reverse(row.publicId, toApiDateTime(todayInputDateValue()))
      .pipe(
        catchError((err) => {
          this.error.set(this.formatError(err));
          return of(undefined);
        }),
        finalize(() => this.rowBusyPublicId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((newId) => {
        if (newId) {
          void this.router.navigate(['/app/journal-entries', newId]);
        }
      });
  }

  protected printRow(row: JournalEntryListItemDto, event: Event): void {
    event.stopPropagation();
    void this.router.navigate(['/app/journal-entries', row.publicId]);
  }

  private resolvedBranchFilter(): string {
    const applied = this.appliedBranchId().trim();
    if (applied) {
      return applied;
    }
    return this.tokenStore.getBranchPublicId()?.trim() ?? '';
  }

  private buildStatsListQuery(branchPublicId: string, status: JournalEntryStatus) {
    return {
      pageNumber: 1,
      pageSize: 1,
      branchPublicId,
      status,
      fromDate: this.appliedFrom() || undefined,
      toDate: this.appliedTo() || undefined,
    };
  }

  private ensureUserThenLoad(): void {
    const start = () => {
      const tokenBranch = this.tokenStore.getBranchPublicId() ?? '';
      this.filterBranchId.set(tokenBranch);
      this.appliedBranchId.set(tokenBranch);
      this.reloadAll();
    };
    if (this.auth.user()) {
      start();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => start(),
      error: () => start(),
    });
  }

  private reloadAll(): void {
    this.statsRequest.next();
    this.listRequest.next();
  }

  private formatError(err: unknown): string {
    return formatJournalEntryApiError(err, this.i18n, this.auth, 'journalEntryManagement');
  }
}
