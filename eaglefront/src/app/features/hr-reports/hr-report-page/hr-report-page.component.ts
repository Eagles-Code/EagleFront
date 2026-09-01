import { I18nService } from '../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { HrReportsService } from '../../../core/reports/hr-reports.service';
import { authHasHrReportPermission } from '../../../core/reports/hr-report-permissions';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { currentYearDateRange } from '../../accounting-reports/report-date.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { formatReportError } from '../../accounting-reports/report-errors.util';
import {
  HR_REPORT_BRANCH_STORAGE_KEY,
  readStoredHrBranch,
  resolveDefaultHrBranchPublicId,
  writeStoredHrBranch,
} from '../../../core/hr/hr-branch-context';
import { hrReportsAppPath } from '../hr-reports.routes';
import {
  computeHrColumnTotals,
  extractHrReportSections,
  formatHrReportCell,
  hrReportColumnKeys,
  hrSectionHasSummableFooter,
  type HrReportTableSection,
} from '../hr-report.util';

type ReportFilterMode = 'dateRange' | 'asOf' | 'contractExpiry';

interface ReportMeta {
  titleKey: string;
  filterMode: ReportFilterMode;
}

const REPORT_META: Record<string, ReportMeta> = {
  'attendance-summary': { titleKey: 'hrReports.items.attendanceSummary', filterMode: 'dateRange' },
  'attendance-by-employee': { titleKey: 'hrReports.items.attendanceByEmployee', filterMode: 'dateRange' },
  'leave-summary': { titleKey: 'hrReports.items.leaveSummary', filterMode: 'dateRange' },
  'leave-by-leave-type': { titleKey: 'hrReports.items.leaveByLeaveType', filterMode: 'dateRange' },
  'payroll-summary': { titleKey: 'hrReports.items.payrollSummary', filterMode: 'dateRange' },
  'payroll-by-item-type': { titleKey: 'hrReports.items.payrollByItemType', filterMode: 'dateRange' },
  'workforce-summary': { titleKey: 'hrReports.items.workforceSummary', filterMode: 'asOf' },
  'salary-by-department': { titleKey: 'hrReports.items.salaryByDepartment', filterMode: 'asOf' },
  'contract-expiry': { titleKey: 'hrReports.items.contractExpiry', filterMode: 'contractExpiry' },
};

@Component({
  selector: 'app-hr-report-page',
  imports: [FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './hr-report-page.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', '../../hr/design/hr-design-shared.scss'],
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrReportPageComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(HrReportsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'reports.view';

  protected override get reportFileName(): string {
    return `${this.reportKey()}-report`;
  }

  protected readonly hubPath = hrReportsAppPath();
  protected readonly loading = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly rawReport = signal<unknown>(null);

  protected readonly filterBranchId = signal('');
  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);
  protected readonly filterAsOf = signal(currentYearDateRange().to);
  protected readonly filterHorizonDays = signal(30);
  protected readonly filterApprovedOnly = signal(true);

  protected readonly reportKey = signal('attendance-summary');
  protected readonly needsBranchSelection = signal(false);

  protected readonly meta = computed(() => REPORT_META[this.reportKey()] ?? REPORT_META['attendance-summary']);

  protected readonly reportSections = computed((): HrReportTableSection[] =>
    extractHrReportSections(this.rawReport(), this.reportKey()),
  );

  protected readonly hasReportRows = computed(() =>
    this.reportSections().some((s) => s.rows.length > 0),
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('hrReports.noPermission'), 'hr-report-page-perm-0');
      }
      if (this.needsBranchSelection()) {
        toastPermissionWarning(this.toast, this.i18n.translate('hrReports.branchRequired'), 'hr-report-page-perm-1');
      }
    });

    super();
    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      this.branchLookup
        .getLookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (b) => {
            this.branches.set(b);
            if (!this.filterBranchId().trim()) {
              const resolved = resolveDefaultHrBranchPublicId(
                readStoredHrBranch(HR_REPORT_BRANCH_STORAGE_KEY),
                this.tokenStore.getBranchPublicId(),
                b,
              );
              if (resolved) {
                this.filterBranchId.set(resolved);
                writeStoredHrBranch(HR_REPORT_BRANCH_STORAGE_KEY, resolved);
              }
            }
          },
        });
    });

    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      const key = (data['reportKey'] as string) ?? 'attendance-summary';
      this.reportKey.set(key);
      this.rawReport.set(null);
    });
  }


  protected hasViewPermission(): boolean {
    return authHasHrReportPermission(this.auth);
  }

  protected branchLabel(id: string): string {
    const b = this.branches().find((x) => x.publicId === id);
    return b ? branchLookupLabel(b, this.lang()) : id;
  }

  protected onBranchChange(branchId: string): void {
    this.filterBranchId.set(branchId);
    writeStoredHrBranch(HR_REPORT_BRANCH_STORAGE_KEY, branchId || null);
    if (branchId.trim()) {
      this.tokenStore.setBranchPublicId(branchId.trim());
    }
  }

  protected onFilterFromChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.filterTo());
    this.filterFrom.set(next.from);
    this.filterTo.set(next.to);
  }

  protected onFilterToChange(value: string): void {
    this.filterTo.set(value);
  }

  protected runReport(): void {
    const branchId = this.filterBranchId().trim() || this.tokenStore.getBranchPublicId() || '';
    if (!branchId) {
      this.needsBranchSelection.set(true);
      this.error.set(this.i18n.translate('hrReports.branchRequired'));
      return;
    }
    this.needsBranchSelection.set(false);
    this.loading.set(true);
    const req = this.buildRequest(branchId);
    req.pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (raw) => this.rawReport.set(raw),
      error: (err: unknown) => {
        this.rawReport.set(null);
        this.error.set(formatReportError(this.i18n, err));
      },
    });
  }

  protected sectionColumns(section: HrReportTableSection): string[] {
    return hrReportColumnKeys(section.rows);
  }

  protected override exportCsv(): void {
    if (!this.hasReportRows()) {
      return;
    }
    super.exportCsv();
  }

  protected override exportPdf(): void {
    if (!this.hasReportRows()) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (!this.hasReportRows()) {
      return;
    }
    super.exportExcel();
  }

  protected override printReport(): void {
    if (!this.hasReportRows()) {
      return;
    }
    super.printReport();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const sections = this.reportSections();
    const columns = [
      ...new Set(sections.flatMap((section) => hrReportColumnKeys(section.rows))),
    ].sort();
    const rows: string[][] = [];
    let lastFooterRow: string[] | null = null;
    for (const section of sections) {
      if (section.titleKey) {
        rows.push([
          this.i18n.translate(section.titleKey),
          ...Array(Math.max(0, columns.length - 1)).fill(''),
        ]);
      }
      for (const row of section.rows) {
        rows.push(columns.map((col) => formatHrReportCell(row[col], this.lang())));
      }
      const footerRow = this.buildSectionFooterRow(section);
      if (footerRow) {
        lastFooterRow = footerRow;
      }
    }
    return buildAccountingReportDocument({
      title: this.i18n.translate(this.meta().titleKey),
      columns: columns.map((c) => ({ header: c })),
      rows,
      footerRow: lastFooterRow ?? undefined,
      locale: this.lang() as 'ar' | 'en',
      fileName: this.reportFileName,
    });
  }

  protected cellValue(row: Record<string, unknown>, col: string): string {
    return formatHrReportCell(row[col], this.lang());
  }

  protected showSectionFooter(section: HrReportTableSection): boolean {
    return hrSectionHasSummableFooter(section.rows, this.sectionColumns(section));
  }

  protected footerCellValue(section: HrReportTableSection, col: string, colIndex: number): string {
    if (colIndex === 0) {
      return this.i18n.translate('reportsCommon.tableGrandTotal');
    }
    const totals = computeHrColumnTotals(section.rows, this.sectionColumns(section));
    const value = totals[col];
    if (value === null || value === undefined) {
      return '—';
    }
    return formatHrReportCell(value, this.lang());
  }

  private buildSectionFooterRow(section: HrReportTableSection): string[] | null {
    const cols = this.sectionColumns(section);
    if (!hrSectionHasSummableFooter(section.rows, cols)) {
      return null;
    }
    return cols.map((col, index) => this.footerCellValue(section, col, index));
  }

  private buildRequest(branchId: string): Observable<unknown> {
    const key = this.reportKey();
    const mode = this.meta().filterMode;
    if (mode === 'asOf') {
      const q = { branchPublicId: branchId, asOf: this.filterAsOf() || null };
      if (key === 'salary-by-department') {
        return this.api.salaryByDepartment(q);
      }
      return this.api.workforceSummary(q);
    }
    if (mode === 'contractExpiry') {
      return this.api.contractExpiry({
        branchPublicId: branchId,
        horizonDays: this.filterHorizonDays(),
        asOf: this.filterAsOf() || null,
      });
    }
    const q = {
      branchPublicId: branchId,
      from: this.filterFrom(),
      to: this.filterTo(),
    };
    switch (key) {
      case 'attendance-by-employee':
        return this.api.attendanceByEmployee(q);
      case 'leave-summary':
        return this.api.leaveSummary(q);
      case 'leave-by-leave-type':
        return this.api.leaveByLeaveType({ ...q, approvedOnly: this.filterApprovedOnly() });
      case 'payroll-summary':
        return this.api.payrollSummary(q);
      case 'payroll-by-item-type':
        return this.api.payrollByItemType(q);
      default:
        return this.api.attendanceSummary(q);
    }
  }
}
