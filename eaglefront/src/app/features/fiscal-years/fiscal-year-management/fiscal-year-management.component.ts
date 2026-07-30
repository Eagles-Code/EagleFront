import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { I18nService } from '../../../core/i18n/i18n.service';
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
import { DecimalPipe } from '@angular/common';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, map, of } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import {
  FiscalYearsService,
  NoActiveFiscalYearError,
} from '../../../core/accounting/fiscal-years.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  AccountingPeriodListItemDto,
  FiscalYearDetailDto,
  FiscalYearListItemDto,
} from '../../../core/models/fiscal-year.model';
import { FiscalYearPeriodChangeLogComponent } from '../fiscal-year-period-change-log/fiscal-year-period-change-log.component';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import type { TrialBalancePrintDto } from '../../../core/models/fiscal-year.model';
import {
  buildTrialBalancePrintDocument,
  findCurrentPeriodIndex,
  fiscalYearLabel,
  formatFiscalDate,
  periodClosedDisplayDate,
  periodCode,
  periodLabel,
} from '../fiscal-year.utils';

@Component({
  selector: 'app-fiscal-year-management',
  imports: [DecimalPipe, TranslatePipe, FiscalYearPeriodChangeLogComponent, PrintExportToolbarComponent],
  templateUrl: './fiscal-year-management.component.html',
  styleUrl: './fiscal-year-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FiscalYearManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly fiscalApi = inject(FiscalYearsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  protected override readonly resourceCode = 'accounting.fiscal-year';

  protected override get reportFileName(): string {
    return this.trialBalancePrintData
      ? `trial-balance-${this.trialBalancePrintData.fiscalYearCode}`
      : 'trial-balance';
  }

  private trialBalancePrintData: TrialBalancePrintDto | null = null;

  private readonly listRequest = new Subject<void>();
  private readonly currentRequest = new Subject<void>();
  private readonly periodsRequest = new Subject<string>();

  protected readonly tablePageSize = 10;
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly currentLoading = signal(false);
  protected readonly periodsLoading = signal(false);  protected readonly tableRows = signal<FiscalYearListItemDto[]>([]);
  protected readonly listTotalCount = signal(0);
  protected readonly listTotalPages = signal(0);
  protected readonly currentYear = signal<FiscalYearDetailDto | null>(null);
  protected readonly periods = signal<AccountingPeriodListItemDto[]>([]);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly changeLogOpen = signal(false);

  protected readonly currentPeriodIndex = computed(() => findCurrentPeriodIndex(this.periods()));

  protected readonly closedPeriodsCount = computed(() => this.periods().filter((p) => p.isClosed).length);

  protected readonly remainingPeriodsCount = computed(() => {
    const fy = this.currentYear();
    if (fy?.remainingPeriodsUntilYearClose !== undefined && fy.remainingPeriodsUntilYearClose !== null) {
      return fy.remainingPeriodsUntilYearClose;
    }
    const total = this.periods().length;
    return Math.max(0, total - this.closedPeriodsCount());
  });

  protected readonly closingProgress = computed(() => {
    const total = this.periods().length;
    if (!total) {
      return 0;
    }
    return Math.round((this.closedPeriodsCount() / total) * 100);
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.listTotalPages();
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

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

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fiscalYearManagement.noPermission'), 'fiscal-year-management-perm-0');
      }
    });

    super();
    this.currentRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.currentLoading.set(true);
          return this.fiscalApi.getCurrent().pipe(
            catchError((err: unknown) => {
              if (err instanceof NoActiveFiscalYearError) {
                return of(null);
              }
              throw err;
            }),
            finalize(() => this.currentLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fy) => {
          this.currentYear.set(fy);
          if (fy) {
            this.periodsRequest.next(fy.publicId);
          } else {
            this.periods.set([]);
          }
          this.requestListLoad();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const currentId = this.currentYear()?.publicId;
          return this.fiscalApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.tablePageSize,
              sortBy: 'startDate',
              descending: true,
            })
            .pipe(
              map((pr) => {
                const items = currentId ? pr.items.filter((r) => r.publicId !== currentId) : pr.items;
                const adjustedTotal = currentId ? Math.max(0, pr.totalCount - 1) : pr.totalCount;
                return { ...pr, items, totalCount: adjustedTotal };
              }),
              finalize(() => this.loading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.tableRows.set(pr.items);
          this.listTotalCount.set(pr.totalCount);
          this.listTotalPages.set(Math.max(1, Math.ceil(pr.totalCount / this.tablePageSize)));
        },
        error: (err: unknown) => {
          this.tableRows.set([]);
          this.listTotalCount.set(0);
          this.listTotalPages.set(0);
          this.error.set(this.resolveError(err));
        },
      });

    this.periodsRequest
      .pipe(
        switchMap((fyId) => {
          if (!this.hasPeriodViewPermission()) {
            return EMPTY;
          }
          this.periodsLoading.set(true);
          return this.fiscalApi.listPeriods(fyId).pipe(finalize(() => this.periodsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (list) => this.periods.set([...list].sort((a, b) => a.periodNo - b.periodNo)),
        error: () => this.periods.set([]),
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected override lang(): 'ar' | 'en' {
    return this.i18n.lang();
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.FiscalYear.View');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Accounting.FiscalYear.Create');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Accounting.FiscalYear.Edit');
  }

  protected hasPeriodEditPermission(): boolean {
    return this.auth.hasPermission('Accounting.Period.Edit');
  }

  protected hasPeriodViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.Period.View');
  }

  protected yearLabel(row: FiscalYearListItemDto | FiscalYearDetailDto): string {
    return fiscalYearLabel(row, this.lang());
  }

  protected formatDate(value: string): string {
    return formatFiscalDate(value, this.lang());
  }

  protected periodClosedDate(period: AccountingPeriodListItemDto): string {
    return periodClosedDisplayDate(period, this.lang());
  }

  protected periodDisplayName(period: AccountingPeriodListItemDto): string {
    return periodLabel(period, this.lang());
  }

  protected periodCardCode(period: AccountingPeriodListItemDto): string {
    return periodCode(period.periodNo);
  }

  protected isCurrentPeriod(index: number): boolean {
    return index === this.currentPeriodIndex() && this.currentPeriodIndex() >= 0;
  }

  protected isScheduledPeriod(index: number): boolean {
    const cur = this.currentPeriodIndex();
    return cur >= 0 && index > cur && !this.periods()[index]?.isClosed;
  }

  protected openNewYear(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/fiscal-years/new');
  }

  protected openDetails(row: FiscalYearListItemDto): void {
    void this.router.navigate(['/app/fiscal-years', row.publicId]);
  }

  protected openChangeLog(): void {
    const fy = this.currentYear();
    if (!fy) {
      return;
    }
    this.changeLogOpen.set(true);
  }

  protected closeChangeLog(): void {
    this.changeLogOpen.set(false);
  }

  protected printTrialBalance(): void {
    this.runTrialBalancePrint(() => super.printReport());
  }

  protected exportTrialBalancePdf(): void {
    this.runTrialBalancePrint(() => super.exportPdf());
  }

  protected exportTrialBalanceExcel(): void {
    this.runTrialBalancePrint(() => super.exportExcel());
  }

  protected exportTrialBalanceCsv(): void {
    this.runTrialBalancePrint(() => super.exportCsv());
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    return buildTrialBalancePrintDocument(this.trialBalancePrintData!, this.lang(), {
      colCode: this.i18n.translate('trialBalanceReport.colCode'),
      colAccount: this.i18n.translate('trialBalanceReport.colName'),
      colDebit: this.i18n.translate('trialBalanceReport.colDebit'),
      colCredit: this.i18n.translate('trialBalanceReport.colCredit'),
      colBalance: this.i18n.translate('trialBalanceReport.colNet'),
    });
  }

  private runTrialBalancePrint(action: () => void): void {
    const fy = this.currentYear();
    const branchId = this.auth.getSessionBranchPublicId();
    if (!fy) {
      return;
    }
    if (!branchId) {
      this.error.set(this.i18n.translate('fiscalYear.errors.missingBranch'));
      return;
    }
    this.fiscalApi
      .getTrialBalancePrint(fy.publicId, branchId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.trialBalancePrintData = data;
          action();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected confirmClosePeriod(period: AccountingPeriodListItemDto): void {
    const fy = this.currentYear();
    if (!fy || !this.hasPeriodEditPermission()) {
      return;
    }
    const msg = this.i18n.translate('fiscalYearManagement.confirmClosePeriod');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(period.publicId);
    this.fiscalApi
      .closePeriod(fy.publicId, period.publicId)
      .pipe(
        finalize(() => this.rowBusyPublicId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.periodsRequest.next(fy.publicId);
          this.currentRequest.next();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected confirmFinalClose(): void {
    const fy = this.currentYear();
    if (!fy || !this.hasEditPermission()) {
      return;
    }
    const msg = this.i18n.translate('fiscalYearManagement.confirmCloseYear');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(fy.publicId);
    this.fiscalApi
      .close(fy.publicId)
      .pipe(
        finalize(() => this.rowBusyPublicId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected currentYearTitle(): string {
    const y = this.currentYear();
    return y ? this.yearLabel(y) : '';
  }

  protected currentYearYearParam(): string {
    const y = this.currentYear();
    if (!y) {
      return '';
    }
    return y.code || y.nameAr;
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.listTotalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  private ensureUserThenLoad(): void {
    if (this.auth.user()) {
      this.refreshData();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.refreshData(),
      error: () => this.refreshData(),
    });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.currentRequest.next();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('fiscalYearManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
