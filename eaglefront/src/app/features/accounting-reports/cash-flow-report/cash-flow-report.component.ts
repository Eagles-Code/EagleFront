import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { REPORT_PERMISSIONS } from '../../../core/accounting/report-permissions';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { SimpleCashFlowDto } from '../../../core/models/accounting-report.model';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import { currentYearDateRange } from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { ReportFilterStateService } from '../report-filter-state.service';
import { downloadCsv, openReportPrintWindow } from '../report-print.util';

@Component({
  selector: 'app-cash-flow-report',
  imports: [FormsModule, RouterLink, TranslatePipe],
  templateUrl: './cash-flow-report.component.html',
  styleUrls: ['../rep-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashFlowReportComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly filterState = inject(ReportFilterStateService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly lang = this.i18n.lang;
  protected readonly hubPath = accountingReportsAppPath();

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<SimpleCashFlowDto | null>(null);

  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);

  constructor() {
    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () =>
            this.reportCurrency.ensureContext().subscribe({
              next: () => this.initAndLoad(),
              error: () => this.initAndLoad(),
            }),
          error: () => this.initAndLoad(),
        });
    });
  }

  protected hasViewPermission(): boolean {
    return (
      this.auth.hasPermission(REPORT_PERMISSIONS.view) ||
      this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.view)
    );
  }

  protected formatMoney(n: number): string {
    return this.reportCurrency.formatAmount(n, this.lang());
  }

  protected defaultCurrencyLabel(): string {
    return this.i18n.translate('reportsCommon.defaultCurrency', {
      currency: this.reportCurrency.defaultCurrencyLabel(this.lang()),
    });
  }

  protected lineLabel(ar: string, en: string): string {
    return this.lang() === 'ar' ? ar || en : en || ar;
  }

  protected load(): void {
    const branchId = this.tokenStore.getBranchPublicId() ?? '';
    if (!branchId || !this.hasViewPermission()) {
      return;
    }
    this.filterState.recordLastReport('cash-flow', 'التدفقات النقدية', 'Cash flows');
    this.loading.set(true);
    this.error.set(null);
    this.reportsApi
      .getSimpleCashFlow(branchId, this.filterFrom(), this.filterTo())
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError((err) => {
          this.error.set(formatReportError(this.i18n, err));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (dto) => this.data.set(dto),
      });
  }

  protected printReport(): void {
    const d = this.data();
    if (!d) {
      return;
    }
    openReportPrintWindow({
      locale: this.lang(),
      title: this.i18n.translate('cashFlowReport.pageTitle'),
      subtitle: `${this.filterFrom()} — ${this.filterTo()}`,
      columns: [
        { header: this.i18n.translate('cashFlowReport.colItem') },
        { header: this.i18n.translate('cashFlowReport.colAmount'), align: 'end' },
      ],
      rows: d.lines.map((l) => ({
        cells: [this.lineLabel(l.labelAr, l.labelEn), this.formatMoney(l.amount)],
      })),
    });
  }

  protected exportCsv(): void {
    const d = this.data();
    if (!d) {
      return;
    }
    downloadCsv(
      `cash-flow-${this.filterTo()}.csv`,
      [
        this.i18n.translate('cashFlowReport.colItem'),
        this.i18n.translate('cashFlowReport.colAmount'),
      ],
      d.lines.map((l) => [this.lineLabel(l.labelAr, l.labelEn), String(l.amount)]),
    );
  }

  private initAndLoad(): void {
    const saved = this.filterState.read();
    if (saved) {
      this.filterFrom.set(saved.from);
      this.filterTo.set(saved.to);
    }
    if (this.hasViewPermission() && this.tokenStore.getBranchPublicId()) {
      this.load();
    }
  }
}
