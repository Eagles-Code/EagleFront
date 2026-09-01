import { I18nService } from '../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe, DatePipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import {
  PARTNER_LEDGER_PERMISSIONS,
  authHasPartnerLedgerPermission,
} from '../../../core/accounting/partner-ledger-permissions';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { PartnersService } from '../../../core/partners/partners.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { PartnerLedgerReportDto } from '../../../core/models/accounting-report.model';
import type { PartnerLookupItem } from '../../../core/models/partner.model';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { accountingReportsAppPath } from '../accounting-reports.routes';
import { currentYearDateRange } from '../report-date.util';
import { formatReportError } from '../report-errors.util';
import { ReportCurrencyService } from '../report-currency.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';

@Component({
  selector: 'app-partner-ledger-report',
  imports: [DecimalPipe, DatePipe, FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './partner-ledger-report.component.html',
  styleUrls: ['../rep-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerLedgerReportComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'accounting.partner-ledger';

  protected override get reportFileName(): string {
    return `partner-ledger-${this.filterTo()}`;
  }

  protected readonly hubPath = accountingReportsAppPath();
  protected readonly loading = signal(false);
  protected readonly data = signal<PartnerLedgerReportDto | null>(null);
  protected readonly partners = signal<PartnerLookupItem[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly filterPartnerId = signal('');
  protected readonly filterBranchId = signal('');
  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('partnerLedgerReport.noPermission'), 'partner-ledger-report-perm-0');
      }
    });

    super();
    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      this.reportCurrency.ensureContext().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      this.partnersApi
        .lookupParents({ includeInactive: false })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (items: PartnerLookupItem[]) => this.partners.set(items), error: () => this.partners.set([]) });
      this.branchLookup
        .getLookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (items) => this.branches.set(items), error: () => this.branches.set([]) });
      const branch = this.tokenStore.getBranchPublicId() ?? '';
      this.filterBranchId.set(branch);
      const partnerFromRoute = this.route.snapshot.queryParamMap.get('partnerPublicId')?.trim() ?? '';
      if (partnerFromRoute) {
        this.filterPartnerId.set(partnerFromRoute);
        this.load();
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasPartnerLedgerPermission(this.auth, PARTNER_LEDGER_PERMISSIONS.view);
  }

  protected formatMoney(n: number): string {
    return this.reportCurrency.formatAmount(n, this.lang());
  }

  protected onFilterFromChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.filterTo());
    this.filterFrom.set(next.from);
    this.filterTo.set(next.to);
  }

  protected onFilterToChange(value: string): void {
    this.filterTo.set(value);
  }

  protected partnerLabel(p: PartnerLookupItem): string {
    return this.lang() === 'ar' ? p.nameAr || p.nameEn : p.nameEn || p.nameAr;
  }

  protected branchLabel(b: BranchLookupItem): string {
    return branchLookupLabel(b, this.lang());
  }

  protected load(): void {
    const partnerId = this.filterPartnerId().trim();
    if (!partnerId || !this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    this.reportsApi
      .getPartnerLedger(
        partnerId,
        this.filterFrom(),
        this.filterTo(),
        this.filterBranchId().trim() || null,
      )
      .pipe(
        catchError((err) => {
          this.error.set(formatReportError(this.i18n, err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => this.data.set(result));
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const report = this.data()!;
    return buildAccountingReportDocument({
      title: this.i18n.translate('partnerLedgerReport.pageTitle'),
      subtitle: `${report.partnerCode} — ${this.filterFrom()} — ${this.filterTo()}`,
      columns: [
        { header: this.i18n.translate('partnerLedgerReport.colDate') },
        { header: this.i18n.translate('partnerLedgerReport.colDocument') },
        { header: this.i18n.translate('partnerLedgerReport.colDebit'), align: 'end' },
        { header: this.i18n.translate('partnerLedgerReport.colCredit'), align: 'end' },
        { header: this.i18n.translate('partnerLedgerReport.colBalance'), align: 'end' },
      ],
      rows: report.lines.map((line) => [
        line.transactionDate.slice(0, 10),
        line.documentNo,
        this.formatMoney(line.debit),
        this.formatMoney(line.credit),
        this.formatMoney(line.balance),
      ]),
      footerRow: report.lines.length
        ? [
            '',
            this.i18n.translate('reportsCommon.periodTotals'),
            this.formatMoney(report.totalDebit),
            this.formatMoney(report.totalCredit),
            this.formatMoney(report.closingBalance),
          ]
        : undefined,
      locale: this.lang() as 'ar' | 'en',
      fileName: this.reportFileName,
    });
  }
}
