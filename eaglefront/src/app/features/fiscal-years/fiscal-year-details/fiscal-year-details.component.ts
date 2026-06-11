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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { FiscalYearsService } from '../../../core/accounting/fiscal-years.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { PrintExportFacade } from '../../../core/print-export/services/print-export-facade.service';
import { I18nService } from '../../../core/i18n/i18n.service';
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

type PeriodFilter = 'all' | 'open' | 'closed';

@Component({
  selector: 'app-fiscal-year-details',
  imports: [DecimalPipe, RouterLink, TranslatePipe, PrintExportToolbarComponent],
  templateUrl: './fiscal-year-details.component.html',
  styleUrl: './fiscal-year-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FiscalYearDetailsComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly fiscalApi = inject(FiscalYearsService);
  private readonly printExport = inject(PrintExportFacade);

  private static readonly RESOURCE = 'accounting.fiscal-year';

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<FiscalYearDetailDto | null>(null);
  protected readonly periods = signal<AccountingPeriodListItemDto[]>([]);
  protected readonly financialSummary = signal<FiscalYearFinancialSummaryDto | null>(null);
  protected readonly operationStats = signal<FiscalYearOperationStatsDto | null>(null);
  protected readonly periodFilter = signal<PeriodFilter>('all');
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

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
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadAll();
  }

  protected lang(): 'ar' | 'en' {
    return this.i18n.lang();
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.FiscalYear.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Accounting.FiscalYear.Edit');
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

  protected printReport(): void {
    this.runTrialBalancePrint((doc, fileName) => this.printExport.preview(doc, this.printOptions(fileName)));
  }

  protected exportPdf(): void {
    this.runTrialBalancePrint((doc, fileName) => this.printExport.exportPdf(doc, this.printOptions(fileName)));
  }

  protected exportExcel(): void {
    this.runTrialBalancePrint((doc, fileName) => this.printExport.exportExcel(doc, this.printOptions(fileName)));
  }

  protected exportCsv(): void {
    this.runTrialBalancePrint((doc, fileName) => this.printExport.exportCsv(doc, this.printOptions(fileName)));
  }

  private printOptions(fileName: string) {
    return { resourceCode: FiscalYearDetailsComponent.RESOURCE, fileName };
  }

  private buildPrintDocument(data: TrialBalancePrintDto): PrintDocumentRequest {
    return buildTrialBalancePrintDocument(data, this.lang(), {
      colCode: this.i18n.translate('trialBalanceReport.colCode'),
      colAccount: this.i18n.translate('trialBalanceReport.colName'),
      colDebit: this.i18n.translate('trialBalanceReport.colDebit'),
      colCredit: this.i18n.translate('trialBalanceReport.colCredit'),
      colBalance: this.i18n.translate('trialBalanceReport.colNet'),
    });
  }

  private runTrialBalancePrint(action: (doc: PrintDocumentRequest, fileName: string) => void): void {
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
          const fileName = `trial-balance-${data.fiscalYearCode}`;
          action(this.buildPrintDocument(data), fileName);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected confirmCloseYear(): void {
    const id = this.publicId();
    if (!id || !this.hasEditPermission()) {
      return;
    }
    const msg = this.i18n.translate('fiscalYearDetails.confirmCloseYear');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.saving.set(true);
    this.fiscalApi
      .close(id)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadAll(),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected togglePeriod(period: AccountingPeriodListItemDto): void {
    const fyId = this.publicId();
    if (!fyId || !this.hasPeriodEditPermission()) {
      return;
    }
    const msg = period.isClosed
      ? this.i18n.translate('fiscalYearDetails.confirmReopenPeriod')
      : this.i18n.translate('fiscalYearDetails.confirmClosePeriod');
    if (!globalThis.confirm?.(msg)) {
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
        next: () => this.loadPeriodsAndDetail(fyId),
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
