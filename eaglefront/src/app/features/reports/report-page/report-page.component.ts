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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import {
  OperationalReportsService,
  type OperationalReportParams,
} from '../../../core/reports/operational-reports.service';
import { authHasOperationalReportPermission } from '../../../core/reports/reports-permissions';
import { buildAccountingReportDocument } from '../../../core/print-export/mappers/accounting-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { ReportHeaderComponent } from '../../../core/reporting/report-header.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { currentYearDateRange } from '../../accounting-reports/report-date.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { formatReportError } from '../../accounting-reports/report-errors.util';
import {
  readStoredHrBranch,
  resolveDefaultHrBranchPublicId,
  writeStoredHrBranch,
} from '../../../core/hr/hr-branch-context';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { PartnersService } from '../../../core/partners/partners.service';
import { CategoriesService } from '../../../core/categories/categories.service';
import { SafesLookupService } from '../../../core/treasury/safes-lookup.service';
import { BankAccountsLookupService } from '../../../core/treasury/bank-accounts-lookup.service';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { PartnerLookupItem } from '../../../core/models/partner.model';
import type { CategoryLookupItem } from '../../../core/models/category.model';
import type { SafeLedgerLookupDto } from '../../../core/models/ledger-dimension.model';
import type { BankAccountLedgerLookupDto } from '../../../core/models/ledger-dimension.model';
import {
  findReportDefinition,
  reportDescKey,
  reportsAppPath,
  type ReportDefinition,
  type ReportFilterId,
} from '../report-registry';
import { OPERATIONAL_REPORT_BRANCH_STORAGE_KEY } from '../report-branch-context';
import {
  computeColumnTotals,
  extractReportSections,
  formatReportCell,
  getReportColumns,
  sectionHasSummableFooter,
  type ReportColumn,
  type ReportTableSection,
} from '../report-table.util';

@Component({
  selector: 'app-report-page',
  imports: [FormsModule, RouterLink, TranslatePipe, PrintExportToolbarComponent, ReportHeaderComponent, AppDateInputComponent],
  templateUrl: './report-page.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', '../reports-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportPageComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(OperationalReportsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly partnersService = inject(PartnersService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly safesLookup = inject(SafesLookupService);
  private readonly bankAccountsLookup = inject(BankAccountsLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'reports.view';

  protected readonly hubPath = reportsAppPath();
  protected readonly loading = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly partners = signal<PartnerLookupItem[]>([]);
  protected readonly categories = signal<CategoryLookupItem[]>([]);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly bankAccounts = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly rawReport = signal<unknown>(null);

  protected readonly filterBranchId = signal('');
  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);
  protected readonly filterAsOf = signal(currentYearDateRange().to);
  protected readonly filterWarehouseId = signal('');
  protected readonly filterCurrencyId = signal('');
  protected readonly filterPartnerId = signal('');
  protected readonly filterCategoryId = signal('');
  protected readonly filterSafeId = signal('');
  protected readonly filterBankAccountId = signal('');
  protected readonly filterTop = signal(50);
  protected readonly filterSortBy = signal('Revenue');
  protected readonly filterOverdueOnly = signal(false);
  protected readonly filterMinDaysWithoutMovement = signal(90);
  protected readonly filterSessionId = signal('');
  protected readonly filterGroupBy = signal('Category');
  protected readonly filterProductTerm = signal('');
  protected readonly filterSerial = signal('');
  protected readonly filterRejectionFrom = signal(currentYearDateRange().from);
  protected readonly filterRejectionTo = signal(currentYearDateRange().to);

  protected readonly category = signal('');
  protected readonly reportKey = signal('');
  protected readonly needsBranchSelection = signal(false);

  protected readonly definition = computed((): ReportDefinition | undefined =>
    findReportDefinition(this.category(), this.reportKey()),
  );

  protected readonly reportSections = computed((): ReportTableSection[] =>
    extractReportSections(this.rawReport(), this.lang(), this.i18n.translate.bind(this.i18n)),
  );

  protected readonly hasReportRows = computed(() =>
    this.reportSections().some((s) => s.rows.length > 0),
  );

  protected override get reportFileName(): string {
    const def = this.definition();
    return def ? `${def.category}-${def.key}-report` : 'report';
  }

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reports.noPermission'), 'report-page-perm-0');
      }
      if (this.needsBranchSelection()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reports.branchRequired'), 'report-page-perm-1');
      }
    });

    super();
    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      this.loadLookups();
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const category = params.get('category') ?? '';
      const key = params.get('reportKey') ?? '';
      this.category.set(category);
      this.reportKey.set(key);
      this.rawReport.set(null);
      const def = findReportDefinition(category, key);
      if (def?.externalPath) {
        void this.router.navigateByUrl(def.externalPath);
        return;
      }
      if (!def) {
        void this.router.navigateByUrl(this.hubPath);
      }
    });
  }

  protected reportSubtitle(): string {
    const def = this.definition();
    return def ? this.i18n.translate(reportDescKey(def)) : '';
  }

  protected effectiveBranchLabel(): string | null {
    const id = this.filterBranchId().trim() || this.tokenStore.getBranchPublicId() || '';
    return id ? this.branchLabel(id) : null;
  }

  protected hasViewPermission(): boolean {
    const def = this.definition();
    if (!def) {
      return false;
    }
    return authHasOperationalReportPermission(this.auth, def.permission ?? 'reports.view');
  }

  protected hasFilter(filter: ReportFilterId): boolean {
    return (this.definition()?.filters ?? []).includes(filter);
  }

  protected branchLabel(id: string): string {
    const b = this.branches().find((x) => x.publicId === id);
    return b ? branchLookupLabel(b, this.lang()) : id;
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    return this.lang() === 'ar' ? w.nameAr || w.code : w.nameEn || w.code;
  }

  protected currencyLabel(c: CodeLookupItem): string {
    return c.code ? `${c.code}` : c.publicId;
  }

  protected partnerLabel(p: PartnerLookupItem): string {
    const name = this.lang() === 'ar' ? p.nameAr : p.nameEn;
    return `${p.code} — ${name}`;
  }

  protected categoryLabel(c: CategoryLookupItem): string {
    const name = this.lang() === 'ar' ? c.nameAr : c.nameEn;
    return `${c.code} — ${name}`;
  }

  protected safeLabel(s: SafeLedgerLookupDto): string {
    return s.nameAr || s.nameEn || s.code || s.publicId;
  }

  protected bankAccountLabel(b: BankAccountLedgerLookupDto): string {
    const name = this.lang() === 'ar' ? b.nameAr : b.nameEn;
    return name || b.code || b.publicId;
  }

  protected onBranchChange(branchId: string): void {
    this.filterBranchId.set(branchId);
    writeStoredHrBranch(OPERATIONAL_REPORT_BRANCH_STORAGE_KEY, branchId || null);
    if (branchId.trim()) {
      this.tokenStore.setBranchPublicId(branchId.trim());
      this.loadWarehouses(branchId);
      this.loadSafes(branchId);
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

  protected onFilterRejectionFromChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.filterRejectionTo());
    this.filterRejectionFrom.set(next.from);
    this.filterRejectionTo.set(next.to);
  }

  protected onFilterRejectionToChange(value: string): void {
    this.filterRejectionTo.set(value);
  }

  protected runReport(): void {
    const def = this.definition();
    if (!def?.endpoint) {
      return;
    }

    const branchId = this.filterBranchId().trim() || this.tokenStore.getBranchPublicId() || '';
    if (this.hasFilter('branch') && !branchId) {
      this.needsBranchSelection.set(true);
      this.error.set(this.i18n.translate('reports.branchRequired'));
      return;
    }

    if (this.hasFilter('partner') && !this.filterPartnerId().trim()) {
      this.error.set(this.i18n.translate('reports.partnerRequired'));
      return;
    }
    if (this.hasFilter('currency') && def.filters.includes('partner') && !this.filterCurrencyId().trim()) {
      this.error.set(this.i18n.translate('reports.currencyRequired'));
      return;
    }

    this.needsBranchSelection.set(false);
    this.loading.set(true);
    const params = this.buildParams(branchId);
    this.api
      .run(def.endpoint, params)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (raw) => this.rawReport.set(raw),
        error: (err: unknown) => {
          this.rawReport.set(null);
          this.error.set(formatReportError(this.i18n, err));
        },
      });
  }

  protected sectionColumns(section: ReportTableSection): ReportColumn[] {
    const translate = this.i18n.translate.bind(this.i18n);
    return getReportColumns(section.rows, this.lang(), this.definition()?.columnOrder, translate);
  }

  protected sectionTitle(section: ReportTableSection): string {
    return section.title;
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
    const def = this.definition();
    const sections = this.reportSections();
    const lang = this.lang();
    const order = def?.columnOrder;
    const translate = this.i18n.translate.bind(this.i18n);
    const labelToKey = new Map<string, string>();
    for (const section of sections) {
      for (const col of getReportColumns(section.rows, lang, order, translate)) {
        labelToKey.set(col.label, col.sourceKey);
      }
    }
    const columnLabels = [...labelToKey.keys()];
    const rows: string[][] = [];
    let lastFooterRow: string[] | null = null;
    for (const section of sections) {
      const title = this.sectionTitle(section);
      if (title) {
        rows.push([title, ...Array(Math.max(0, columnLabels.length - 1)).fill('')]);
      }
      for (const row of section.rows) {
        rows.push(
          columnLabels.map((label) => {
            const key = labelToKey.get(label);
            if (!key) {
              return '';
            }
            const col = sections
              .flatMap((section) => getReportColumns(section.rows, lang, order, translate))
              .find((c) => c.label === label);
            return formatReportCell(row[key], lang, translate, col?.id);
          }),
        );
      }
      const footerRow = this.buildSectionFooterRow(section);
      if (footerRow) {
        lastFooterRow = footerRow;
      }
    }
    return buildAccountingReportDocument({
      title: def ? this.i18n.translate(def.titleKey) : this.reportFileName,
      columns: columnLabels.map((header) => ({ header })),
      rows,
      footerRow: lastFooterRow ?? undefined,
      locale: lang as 'ar' | 'en',
      fileName: this.reportFileName,
    });
  }

  protected cellValue(row: Record<string, unknown>, col: ReportColumn): string {
    return formatReportCell(row[col.sourceKey], this.lang(), this.i18n.translate.bind(this.i18n), col.id);
  }

  protected showSectionFooter(section: ReportTableSection): boolean {
    return sectionHasSummableFooter(section, this.sectionColumns(section));
  }

  protected sectionFooterTotals(section: ReportTableSection): Record<string, number | null> {
    return computeColumnTotals(section.rows, this.sectionColumns(section));
  }

  protected footerCellValue(section: ReportTableSection, col: ReportColumn, colIndex: number): string {
    if (colIndex === 0) {
      return this.i18n.translate('reportsCommon.tableGrandTotal');
    }
    const totals = this.sectionFooterTotals(section);
    const value = totals[col.id];
    if (value === null || value === undefined) {
      return '—';
    }
    return formatReportCell(value, this.lang(), this.i18n.translate.bind(this.i18n), col.id);
  }

  private buildSectionFooterRow(section: ReportTableSection): string[] | null {
    if (!this.showSectionFooter(section)) {
      return null;
    }
    const columns = this.sectionColumns(section);
    return columns.map((col, index) => this.footerCellValue(section, col, index));
  }

  private loadLookups(): void {
    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (b) => {
          this.branches.set(b);
          if (!this.filterBranchId().trim()) {
            const resolved = resolveDefaultHrBranchPublicId(
              readStoredHrBranch(OPERATIONAL_REPORT_BRANCH_STORAGE_KEY),
              this.tokenStore.getBranchPublicId(),
              b,
            );
            if (resolved) {
              this.filterBranchId.set(resolved);
              writeStoredHrBranch(OPERATIONAL_REPORT_BRANCH_STORAGE_KEY, resolved);
              this.loadWarehouses(resolved);
              this.loadSafes(resolved);
            }
          }
        },
      });

    this.currencyLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (c) => this.currencies.set(c) });

    this.partnersService
      .lookupParents({ includeInactive: false })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (p) => this.partners.set(p) });

    this.categoriesService
      .lookup({ includeInactive: false })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (c) => this.categories.set(c) });

    this.bankAccountsLookup
      .lookup(false)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (b) => this.bankAccounts.set(b) });
  }

  private loadWarehouses(branchId: string): void {
    this.warehousesService
      .lookup({ branchPublicId: branchId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (w) => this.warehouses.set(w) });
  }

  private loadSafes(branchId: string): void {
    this.safesLookup
      .lookup(branchId, false)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (s) => this.safes.set(s) });
  }

  private buildParams(branchId: string): OperationalReportParams {
    const params: OperationalReportParams = {};
    if (this.hasFilter('branch') && branchId) {
      params['branchPublicId'] = branchId;
    }
    if (this.hasFilter('dateRange')) {
      if (this.filterFrom().trim()) {
        params['from'] = this.filterFrom().trim();
      }
      if (this.filterTo().trim()) {
        params['to'] = this.filterTo().trim();
      }
    }
    if (this.hasFilter('asOf') && this.filterAsOf().trim()) {
      params['asOf'] = this.filterAsOf().trim();
    }
    if (this.hasFilter('warehouse') && this.filterWarehouseId().trim()) {
      params['warehousePublicId'] = this.filterWarehouseId().trim();
    }
    if (this.hasFilter('currency') && this.filterCurrencyId().trim()) {
      params['currencyPublicId'] = this.filterCurrencyId().trim();
    }
    if (this.hasFilter('partner') && this.filterPartnerId().trim()) {
      params['partnerPublicId'] = this.filterPartnerId().trim();
    }
    if (this.hasFilter('category') && this.filterCategoryId().trim()) {
      params['categoryPublicId'] = this.filterCategoryId().trim();
    }
    if (this.hasFilter('safe') && this.filterSafeId().trim()) {
      params['safePublicId'] = this.filterSafeId().trim();
    }
    if (this.hasFilter('bankAccount') && this.filterBankAccountId().trim()) {
      params['bankAccountPublicId'] = this.filterBankAccountId().trim();
    }
    if (this.hasFilter('top')) {
      params['top'] = this.filterTop();
    }
    if (this.hasFilter('sortBy') && this.filterSortBy().trim()) {
      params['sortBy'] = this.filterSortBy().trim();
    }
    if (this.hasFilter('overdueOnly')) {
      params['overdueOnly'] = this.filterOverdueOnly();
    }
    if (this.hasFilter('minDaysWithoutMovement')) {
      params['minDaysWithoutMovement'] = this.filterMinDaysWithoutMovement();
    }
    if (this.hasFilter('sessionId') && this.filterSessionId().trim()) {
      params['sessionPublicId'] = this.filterSessionId().trim();
    }
    if (this.hasFilter('groupBy') && this.filterGroupBy().trim()) {
      params['groupBy'] = this.filterGroupBy().trim();
    }
    if (this.hasFilter('productTerm') && this.filterProductTerm().trim()) {
      params['productTerm'] = this.filterProductTerm().trim();
    }
    if (this.hasFilter('serial') && this.filterSerial().trim()) {
      params['serialNo'] = this.filterSerial().trim();
    }
    if (this.hasFilter('rejectionDateRange')) {
      if (this.filterRejectionFrom().trim()) {
        params['rejectionFrom'] = this.filterRejectionFrom().trim();
      }
      if (this.filterRejectionTo().trim()) {
        params['rejectionTo'] = this.filterRejectionTo().trim();
      }
    }
    return params;
  }
}
