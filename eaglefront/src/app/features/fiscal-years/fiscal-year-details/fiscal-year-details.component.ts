import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { FiscalYearsService } from '../../../core/accounting/fiscal-years.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { AuthService } from '../../../core/auth/auth.service';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  AccountingPeriodListItemDto,
  FiscalYearDetailDto,
  FiscalYearFinancialSummaryDto,
  FiscalYearOperationStatsDto,
} from '../../../core/models/fiscal-year.model';
import {
  buildTrialBalancePrintDocument,
  fiscalYearLabel,
  formatFiscalDate,
  formatFiscalDateLong,
  periodLabel,
} from '../fiscal-year.utils';
import type { TrialBalancePrintDto } from '../../../core/models/fiscal-year.model';
import { AppButtonComponent } from '../../../shared/components';
import { AppConfirmDialogComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';

type PeriodFilter = 'all' | 'open' | 'closed';
type PendingConfirmAction = 'closeYear' | 'togglePeriod';

@Component({
  selector: 'app-fiscal-year-details',
  imports: [
    DecimalPipe,
    TranslatePipe,
    PrintExportToolbarComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppConfirmDialogComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './fiscal-year-details.component.html',
  styleUrl: './fiscal-year-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FiscalYearDetailsComponent extends BaseReportComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fiscalApi = inject(FiscalYearsService);
  private readonly currencyFormat = inject(CurrencyFormatService);

  protected override readonly resourceCode = 'accounting.fiscal-year';

  protected override get reportFileName(): string {
    return this.trialBalancePrintData
      ? `trial-balance-${this.trialBalancePrintData.fiscalYearCode}`
      : 'trial-balance';
  }

  private trialBalancePrintData: TrialBalancePrintDto | null = null;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<FiscalYearDetailDto | null>(null);
  protected readonly periods = signal<AccountingPeriodListItemDto[]>([]);
  protected readonly financialSummary = signal<FiscalYearFinancialSummaryDto | null>(null);
  protected readonly operationStats = signal<FiscalYearOperationStatsDto | null>(null);
  protected readonly periodFilter = signal<PeriodFilter>('all');
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly confirmVisible = signal(false);
  protected readonly pendingConfirmAction = signal<PendingConfirmAction | null>(null);
  protected readonly pendingPeriod = signal<AccountingPeriodListItemDto | null>(null);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly pageTitle = computed(() => {
    const year = this.yearTitle();
    return year
      ? this.i18n.translate('fiscalYearDetails.pageTitle', { year })
      : this.i18n.translate('fiscalYearDetails.backToList');
  });

  protected readonly pageDescription = computed(() => {
    const year = this.yearTitle();
    return year ? this.i18n.translate('fiscalYearDetails.breadcrumb', { year }) : null;
  });

  protected readonly confirmMessage = computed(() => {
    const action = this.pendingConfirmAction();
    if (action === 'closeYear') {
      return this.i18n.translate('fiscalYearDetails.confirmCloseYear');
    }
    const period = this.pendingPeriod();
    return period?.isClosed
      ? this.i18n.translate('fiscalYearDetails.confirmReopenPeriod')
      : this.i18n.translate('fiscalYearDetails.confirmClosePeriod');
  });

  protected readonly confirmLabel = computed(() => {
    const action = this.pendingConfirmAction();
    if (action === 'closeYear') {
      return this.i18n.translate('fiscalYearDetails.closeYear');
    }
    const period = this.pendingPeriod();
    return period?.isClosed
      ? this.i18n.translate('fiscalYearDetails.reopenPeriod')
      : this.i18n.translate('fiscalYearDetails.closePeriod');
  });

  protected readonly filteredPeriods = computed(() => {
    const filter = this.periodFilter();
    const list = this.periods();
    if (filter === 'open') {
      return list.filter((p) => !p.isClosed);
    }
    if (filter === 'closed') {
      return list.filter((p) => p.isClosed);
    }
    return list;
  });

  protected readonly openPeriodsCount = computed(() => this.periods().filter((p) => !p.isClosed).length);

  protected readonly statusDateRange = computed(() => {
    const d = this.detail();
    if (!d) {
      return '';
    }
    const locale = this.i18n.lang();
    return `${formatFiscalDateLong(d.startDate, locale)} – ${formatFiscalDateLong(d.endDate, locale)}`;
  });

  constructor() {
    super();
    this.ensureDefaultTemplate();
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadAll();
  }

  protected override lang(): 'ar' | 'en' {
    return this.i18n.lang();
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.FiscalYear.View');
  }

  protected defaultCurrencySuffix(): string {
    return this.currencyFormat.currencySuffix();
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Accounting.FiscalYear.Edit');
  }

  protected statusSeverity(d: FiscalYearDetailDto): 'success' | 'secondary' {
    return d.isClosed ? 'secondary' : 'success';
  }

  protected hasPeriodEditPermission(): boolean {
    return this.auth.hasPermission('Accounting.Period.Edit');
  }

  protected yearTitle(): string {
    const d = this.detail();
    if (!d) {
      return '';
    }
    return fiscalYearLabel(d, this.lang());
  }

  protected formatDate(value: string): string {
    return formatFiscalDate(value, this.lang());
  }

  protected periodName(period: AccountingPeriodListItemDto): string {
    return periodLabel(period, this.lang());
  }

  protected onFilterChange(value: string): void {
    const v = value as PeriodFilter;
    if (v === 'all' || v === 'open' || v === 'closed') {
      this.periodFilter.set(v);
    }
  }

  protected override printReport(): void {
    this.runTrialBalancePrint(() => super.printReport());
  }

  protected override exportPdf(): void {
    this.runTrialBalancePrint(() => super.exportPdf());
  }

  protected override exportExcel(): void {
    this.runTrialBalancePrint(() => super.exportExcel());
  }

  protected override exportCsv(): void {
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
    const id = this.publicId();
    const branchId = this.auth.getSessionBranchPublicId();
    if (!id || !branchId) {
      this.error.set(this.i18n.translate('fiscalYear.errors.missingBranch'));
      return;
    }
    this.fiscalApi
      .getTrialBalancePrint(id, branchId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.trialBalancePrintData = data;
          action();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected confirmCloseYear(): void {
    const id = this.publicId();
    if (!id || !this.hasEditPermission()) {
      return;
    }
    this.pendingConfirmAction.set('closeYear');
    this.pendingPeriod.set(null);
    this.confirmVisible.set(true);
  }

  protected executeConfirm(): void {
    const action = this.pendingConfirmAction();
    if (action === 'closeYear') {
      this.executeCloseYear();
      return;
    }
    if (action === 'togglePeriod') {
      this.executeTogglePeriod();
    }
  }

  protected closeConfirm(): void {
    if (this.saving() || this.rowBusyPublicId()) {
      return;
    }
    this.confirmVisible.set(false);
    this.pendingConfirmAction.set(null);
    this.pendingPeriod.set(null);
  }

  private executeCloseYear(): void {
    const id = this.publicId();
    if (!id || !this.hasEditPermission()) {
      return;
    }
    this.saving.set(true);
    this.fiscalApi
      .close(id)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.closeConfirm();
          this.loadAll();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected togglePeriod(period: AccountingPeriodListItemDto): void {
    const fyId = this.publicId();
    if (!fyId || !this.hasPeriodEditPermission()) {
      return;
    }
    this.pendingConfirmAction.set('togglePeriod');
    this.pendingPeriod.set(period);
    this.confirmVisible.set(true);
  }

  private executeTogglePeriod(): void {
    const period = this.pendingPeriod();
    const fyId = this.publicId();
    if (!period || !fyId || !this.hasPeriodEditPermission()) {
      return;
    }
    this.rowBusyPublicId.set(period.publicId);
    const req = period.isClosed
      ? this.fiscalApi.reopenPeriod(fyId, period.publicId)
      : this.fiscalApi.closePeriod(fyId, period.publicId);
    req
      .pipe(
        finalize(() => this.rowBusyPublicId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.closeConfirm();
          this.loadPeriodsAndDetail(fyId);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected openEdit(): void {
    const id = this.publicId();
    if (id && this.hasEditPermission()) {
      void this.router.navigate(['/app/fiscal-years', id, 'edit']);
    }
  }

  private loadAll(): void {
    const id = this.publicId();
    if (!id || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    const branchId = this.auth.getSessionBranchPublicId();
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      detail: this.fiscalApi.getByPublicId(id),
      periods: this.fiscalApi.listPeriods(id),
      financial: branchId
        ? this.fiscalApi.getFinancialSummary(id, branchId).pipe(catchError(() => of(null)))
        : of(null),
      ops: branchId
        ? this.fiscalApi.getOperationStats(id, branchId).pipe(catchError(() => of(null)))
        : of(null),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, periods, financial, ops }) => {
          this.detail.set(detail);
          this.periods.set([...periods].sort((a, b) => a.periodNo - b.periodNo));
          this.financialSummary.set(financial);
          this.operationStats.set(ops);
          if (!branchId) {
            this.error.set(this.i18n.translate('fiscalYear.errors.missingBranch'));
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadPeriodsAndDetail(fyId: string): void {
    forkJoin({
      detail: this.fiscalApi.getByPublicId(fyId),
      periods: this.fiscalApi.listPeriods(fyId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, periods }) => {
          this.detail.set(detail);
          this.periods.set([...periods].sort((a, b) => a.periodNo - b.periodNo));
        },
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('fiscalYearDetails.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
