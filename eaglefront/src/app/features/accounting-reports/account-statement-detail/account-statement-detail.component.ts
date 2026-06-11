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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { REPORT_PERMISSIONS } from '../../../core/accounting/report-permissions';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { PrintExportFacade } from '../../../core/print-export/services/print-export-facade.service';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountStatementDetailReportDto } from '../../../core/models/account.model';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import { currentYearDateRange } from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-account-statement-detail',
  imports: [RouterLink, TranslatePipe, PrintExportToolbarComponent],
  templateUrl: './account-statement-detail.component.html',
  styleUrls: ['../rep-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountStatementDetailComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly printExport = inject(PrintExportFacade);

  private static readonly REPORT_RESOURCE = 'reports.view';

  protected readonly lang = this.i18n.lang;
  protected readonly summaryPath = accountingReportsAppPath('account-statements');
  protected readonly pageSize = PAGE_SIZE;

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly report = signal<AccountStatementDetailReportDto | null>(null);
  protected readonly pageIndex = signal(0);

  protected readonly pageSlice = computed(() => {
    const lines = this.report()?.lines ?? [];
    const idx = this.pageIndex();
    const start = idx * PAGE_SIZE;
    return lines.slice(start, start + PAGE_SIZE);
  });

  protected readonly totalPages = computed(() => {
    const total = this.report()?.lines.length ?? 0;
    return Math.max(1, Math.ceil(total / PAGE_SIZE));
  });

  protected readonly paginationLabel = computed(() => {
    const total = this.report()?.lines.length ?? 0;
    if (!total) {
      return '';
    }
    const idx = this.pageIndex();
    const from = idx * PAGE_SIZE + 1;
    const to = Math.min(total, (idx + 1) * PAGE_SIZE);
    return this.i18n
      .translate('accountStatements.pagination')
      .replace('{from}', String(from))
      .replace('{to}', String(to))
      .replace('{total}', String(total));
  });

  constructor() {
    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () =>
            this.reportCurrency.ensureContext().subscribe({
              next: () => this.loadFromRoute(),
              error: () => this.loadFromRoute(),
            }),
          error: () => this.loadFromRoute(),
        });
    });
  }

  protected hasViewPermission(): boolean {
    return (
      this.auth.hasPermission(REPORT_PERMISSIONS.view) ||
      this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.view)
    );
  }

  protected accountTitle(): string {
    const r = this.report();
    if (!r) {
      return '';
    }
    const name = this.lang() === 'ar' ? r.accountNameAr || r.accountNameEn : r.accountNameEn || r.accountNameAr;
    return `${r.accountCode} — ${name}`;
  }

  protected formatMoney(n: number): string {
    const code = this.report()?.accountPublicId
      ? this.reportCurrency.currencyForChartAccount(this.report()!.accountPublicId)
      : this.reportCurrency.defaultCurrencyCode();
    return this.reportCurrency.formatAmount(n, this.lang(), code);
  }

  protected formatDate(iso: string): string {
    return iso.slice(0, 10);
  }

  protected lineDescription(line: { descriptionAr: string; descriptionEn: string; documentNo: string }): string {
    const desc =
      this.lang() === 'ar'
        ? line.descriptionAr || line.descriptionEn
        : line.descriptionEn || line.descriptionAr;
    return desc || line.documentNo;
  }

  protected setPage(page: number): void {
    const max = this.totalPages();
    this.pageIndex.set(Math.min(Math.max(1, page), max) - 1);
  }

  private loadFromRoute(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const accountId = params.get('accountPublicId')?.trim() ?? '';
      const q = this.route.snapshot.queryParamMap;
      const branchId = q.get('branch')?.trim() || (this.tokenStore.getBranchPublicId() ?? '');
      const range = currentYearDateRange();
      const from = q.get('from')?.trim() || range.from;
      const to = q.get('to')?.trim() || range.to;
      if (!accountId || !branchId || !this.hasViewPermission()) {
        return;
      }
      this.loading.set(true);
      this.error.set(null);
      this.reportsApi
        .getAccountStatementDetail(branchId, accountId, from, to)
        .pipe(
          finalize(() => this.loading.set(false)),
          catchError((err) => {
            this.error.set(formatReportError(this.i18n, err));
            return of(null);
          }),
        )
        .subscribe({
          next: (data) => {
            this.report.set(data);
            this.pageIndex.set(0);
          },
        });
    });
  }

  protected printReport(): void {
    if (!this.report()) {
      return;
    }
    this.printExport.preview(this.buildPrintDocument(), this.printOptions());
  }

  protected exportPdf(): void {
    if (!this.report()) {
      return;
    }
    this.printExport.exportPdf(this.buildPrintDocument(), this.printOptions());
  }

  protected exportExcel(): void {
    if (!this.report()) {
      return;
    }
    this.printExport.exportExcel(this.buildPrintDocument(), this.printOptions());
  }

  protected exportCsv(): void {
    if (!this.report()) {
      return;
    }
    this.printExport.exportCsv(this.buildPrintDocument(), this.printOptions());
  }

  private printOptions() {
    const r = this.report()!;
    return {
      resourceCode: AccountStatementDetailComponent.REPORT_RESOURCE,
      fileName: `account-statement-${r.accountCode}-${r.toDate}`,
    };
  }

  private buildPrintDocument(): PrintDocumentRequest {
    const r = this.report()!;
    return buildAccountingReportDocument({
      title: this.i18n.translate('accountStatements.detailTitle'),
      subtitle: `${this.accountTitle()} | ${r.fromDate} — ${r.toDate}`,
      columns: [
        { header: this.i18n.translate('accountStatements.colDate') },
        { header: this.i18n.translate('accountStatements.colDoc') },
        { header: this.i18n.translate('accountStatements.colDescription') },
        { header: this.i18n.translate('accountStatements.colDebit'), align: 'end' },
        { header: this.i18n.translate('accountStatements.colCredit'), align: 'end' },
        { header: this.i18n.translate('accountStatements.colBalance'), align: 'end' },
      ],
      rows: r.lines.map((line) => [
        this.formatDate(line.entryDate),
        line.documentNo,
        this.lineDescription(line),
        this.formatMoney(line.debit),
        this.formatMoney(line.credit),
        this.formatMoney(line.balance),
      ]),
      locale: this.lang(),
      fileName: this.printOptions().fileName,
    });
  }
}
