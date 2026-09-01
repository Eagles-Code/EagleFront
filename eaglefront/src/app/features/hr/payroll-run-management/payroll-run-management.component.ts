import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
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
import { TokenStore } from '../../../core/auth/token-store.service';
import {
  PAYROLL_LIST_BRANCH_STORAGE_KEY,
  readStoredHrBranch,
  resolveDefaultHrBranchPublicId,
  writeStoredHrBranch,
} from '../../../core/hr/hr-branch-context';
import { PAYROLL_PERMISSIONS, authHasPayrollPermission } from '../../../core/hr/payroll-permissions';
import { PayrollRunsService } from '../../../core/hr/payroll-runs.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { PayrollRunListItemDto, PayrollRunStatus } from '../../../core/models/payroll-run.model';
import { hrPayrollAppPath } from '../payroll.routes';
import { RouterLink } from '@angular/router';
import { HrBentoCardComponent } from '../design/hr-bento-card/hr-bento-card.component';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import {
  formatPayrollDate,
  payrollRunStatusBadgeClass,
  payrollRunStatusChipClass,
  payrollRunStatusLabelKey,
  resolvePayrollError,
} from '../payroll.util';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { PAYROLL_RUN_COMPLETED, PAYROLL_RUN_DRAFT } from '../../../core/models/payroll-run.model';

export type PayrollStatusFilter = 'all' | '1' | '2' | '3' | '4';

@Component({
  selector: 'app-payroll-run-management',
  imports: [
    FormsModule,
    RouterLink, TranslatePipe, HrBentoCardComponent,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './payroll-run-management.component.html',
  styleUrls: ['../payroll-shared.scss', './payroll-run-management.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollRunManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(PayrollRunsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly branchFilter = signal('');
  protected readonly statusFilter = signal<PayrollStatusFilter>('all');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly rows = signal<PayrollRunListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  /** No branch selected — list API was not called. */
  protected readonly needsBranchSelection = signal(false);
  /** Branch selected, load finished, zero rows. */
  protected readonly hasBranchNoRows = signal(false);

  protected readonly payrollRunStatusLabelKey = payrollRunStatusLabelKey;
  protected readonly payrollRunStatusBadgeClass = payrollRunStatusBadgeClass;
  protected readonly payrollRunStatusChipClass = payrollRunStatusChipClass;
  protected readonly formatPayrollDate = formatPayrollDate;

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * this.pageSize + 1;
    const to = Math.min(total, (idx + 1) * this.pageSize);
    return { from, to, idx, slice };
  });

  protected readonly kpiTotal = computed(() => this.totalCount());
  protected readonly kpiDraft = computed(() => this.rows().filter((r) => r.status === PAYROLL_RUN_DRAFT).length);
  protected readonly kpiCompleted = computed(() => this.rows().filter((r) => r.status === PAYROLL_RUN_COMPLETED).length);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('payrollManagement.noPermission'), 'payroll-run-management-perm-0');
      }
      if (this.needsBranchSelection()) {
        toastPermissionWarning(this.toast, this.i18n.translate('payrollManagement.branchRequired'), 'payroll-run-management-perm-1');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          const branchId = this.effectiveBranchId();
          if (!branchId) {
            this.needsBranchSelection.set(true);
            this.hasBranchNoRows.set(false);
            this.rows.set([]);
            this.totalCount.set(0);
            this.totalPages.set(0);
            return EMPTY;
          }
          this.needsBranchSelection.set(false);
          this.loading.set(true);
          const sf = this.statusFilter();
          const status = sf === 'all' ? null : (Number(sf) as PayrollRunStatus);
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: branchId,
              status,
              fromUtc,
              toUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          const count = pr.totalCount ?? 0;
          this.rows.set(pr.items ?? []);
          this.totalCount.set(count);
          this.totalPages.set(pr.totalPages ?? 0);
          this.hasBranchNoRows.set(count === 0);
        },
        error: (err: unknown) => {
          this.hasBranchNoRows.set(false);
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolvePayrollError(err, this.i18n));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected hasViewPermission(): boolean {
    return authHasPayrollPermission(this.auth, PAYROLL_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return authHasPayrollPermission(this.auth, PAYROLL_PERMISSIONS.create);
  }

  protected branchLabel(id: string): string {
    const b = this.branches().find((x) => x.publicId === id);
    return b ? branchLookupLabel(b, this.lang()) : id;
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, value || null);
    if (value.trim()) {
      this.tokenStore.setBranchPublicId(value.trim());
    }
    this.pageIndex.set(0);
    this.listRequest.next();
  }

  protected onStatusFilterChange(value: string): void {
    this.statusFilter.set(value as PayrollStatusFilter);
    this.pageIndex.set(0);
    this.listRequest.next();
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageIndex.set(0);
    this.listRequest.next();
  }

  protected refresh(): void {
    this.listRequest.next();
  }

  protected goToPage(page: number): void {
    const idx = page - 1;
    if (idx < 0 || idx >= this.totalPages()) {
      return;
    }
    this.pageIndex.set(idx);
    this.listRequest.next();
  }

  protected openCreate(): void {
    void this.router.navigateByUrl(hrPayrollAppPath('runs/new'));
  }

  protected openDetails(row: PayrollRunListItemDto): void {
    void this.router.navigateByUrl(hrPayrollAppPath(`runs/${row.publicId}`));
  }

  private effectiveBranchId(): string {
    const selected = this.branchFilter().trim();
    if (selected) {
      return selected;
    }
    return this.tokenStore.getBranchPublicId() ?? '';
  }

  private ensureUserThenLoad(): void {
    this.auth
      .loadCurrentUser()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadBranchesAndList(),
        error: () => this.loadBranchesAndList(),
      });
  }

  private loadBranchesAndList(): void {
    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list: BranchLookupItem[]) => {
          this.branches.set(list);
          if (!this.branchFilter().trim()) {
            const resolved = resolveDefaultHrBranchPublicId(
              readStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY),
              this.tokenStore.getBranchPublicId(),
              list,
            );
            if (resolved) {
              this.branchFilter.set(resolved);
              writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, resolved);
            }
          }
          this.listRequest.next();
        },
        error: () => {
          this.branches.set([]);
          this.listRequest.next();
        },
      });
  }
}
