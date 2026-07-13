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
  AppButtonComponent,
  AppConfirmDialogComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppStatusBadgeComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../shared/components';
import { appTableLazyToPageQuery } from '../../../shared/utils/app-table-lazy.util';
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
  imports: [
    DecimalPipe,
    TranslatePipe,
    FiscalYearPeriodChangeLogComponent,
    PrintExportToolbarComponent,
    AppListPageComponent,
    AppButtonComponent,
    AppConfirmDialogComponent,
    AppIconButtonComponent,
    AppStatusBadgeComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
  ],
  templateUrl: './fiscal-year-management.component.html',
  styleUrl: './fiscal-year-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FiscalYearManagementComponent extends BaseReportComponent {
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

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private readonly currentRequest = new Subject<void>();
  private readonly periodsRequest = new Subject<string>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly loading = signal(false);
  protected readonly currentLoading = signal(false);
  protected readonly periodsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly tableRows = signal<FiscalYearListItemDto[]>([]);
  protected readonly listTotalCount = signal(0);
  protected readonly currentYear = signal<FiscalYearDetailDto | null>(null);
  protected readonly periods = signal<AccountingPeriodListItemDto[]>([]);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly changeLogOpen = signal(false);
  protected readonly closePeriodConfirmVisible = signal(false);
  protected readonly finalCloseConfirmVisible = signal(false);
  protected readonly pendingClosePeriod = signal<AccountingPeriodListItemDto | null>(null);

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

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'year',
      header: this.i18n.translate('fiscalYearManagement.colYear'),
      minWidth: '10rem',
    },
    {
      field: 'startDate',
      header: this.i18n.translate('fiscalYearManagement.colStart'),
      minWidth: '9rem',
    },
    {
      field: 'endDate',
      header: this.i18n.translate('fiscalYearManagement.colEnd'),
      minWidth: '9rem',
    },
    {
      field: 'isClosed',
      header: this.i18n.translate('fiscalYearManagement.colStatus'),
      minWidth: '9rem',
    },
    {
      field: 'closedOn',
      header: this.i18n.translate('fiscalYearManagement.colClosedOn'),
      minWidth: '9rem',
    },
  ]);

  constructor() {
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
        switchMap((event) => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.lastLazy = event;
          const page = appTableLazyToPageQuery(event);
          const currentId = this.currentYear()?.publicId;
          return this.fiscalApi
            .listPaged({
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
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
        },
        error: (err: unknown) => {
          this.tableRows.set([]);
          this.listTotalCount.set(0);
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
    this.pendingClosePeriod.set(period);
    this.closePeriodConfirmVisible.set(true);
  }

  protected executeClosePeriod(): void {
    const fy = this.currentYear();
    const period = this.pendingClosePeriod();
    if (!fy || !period || !this.hasPeriodEditPermission()) {
      return;
    }
    this.rowBusyPublicId.set(period.publicId);
    this.fiscalApi
      .closePeriod(fy.publicId, period.publicId)
      .pipe(
        finalize(() => {
          this.rowBusyPublicId.set(null);
          this.closePeriodConfirmVisible.set(false);
          this.pendingClosePeriod.set(null);
        }),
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
    this.finalCloseConfirmVisible.set(true);
  }

  protected executeFinalClose(): void {
    const fy = this.currentYear();
    if (!fy || !this.hasEditPermission()) {
      return;
    }
    this.rowBusyPublicId.set(fy.publicId);
    this.fiscalApi
      .close(fy.publicId)
      .pipe(
        finalize(() => {
          this.rowBusyPublicId.set(null);
          this.finalCloseConfirmVisible.set(false);
        }),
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

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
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
    this.listRequest.next(this.lastLazy);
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
