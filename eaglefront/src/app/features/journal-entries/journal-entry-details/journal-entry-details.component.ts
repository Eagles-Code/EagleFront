import { DecimalPipe } from '@angular/common';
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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, finalize, forkJoin, map, of } from 'rxjs';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { JournalEntriesService } from '../../../core/accounting/journal-entries.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { PartnersForJournalService } from '../../../core/partners/partners-for-journal.service';
import { BankAccountsLookupService } from '../../../core/treasury/bank-accounts-lookup.service';
import { SafesLookupService } from '../../../core/treasury/safes-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintColumnDefinition, PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import type { DimensionOption } from '../../../core/models/ledger-dimension.model';
import {
  JournalEntryStatus,
  JournalEntryPurpose,
  type JournalEntryDetailDto,
} from '../../../core/models/journal-entry.model';
import { AppButtonComponent } from '../../../shared/components';
import { AppConfirmDialogComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';
import { buildJournalLineDimensionIndexes, isGuidLike } from '../journal-line-dimensions.util';
import {
  branchLookupLabel,
  canReverseJournalEntry,
  costCenterLookupLabel,
  currencyPublicIdLabel,
  dimensionOptionLabel,
  formatJournalEntryApiError,
  formatJournalEntryDate,
  journalEntryDetailsStatusKey,
  journalEntryPurposeLabelKey,
  journalLineHasTreasuryInstrument,
  journalPrintColumnFlags,
  roundMoney,
  toApiDateTime,
  todayInputDateValue,
} from '../journal-entry.utils';

type PendingConfirmAction = 'post' | 'delete' | 'reverse';

@Component({
  selector: 'app-journal-entry-details',
  imports: [
    DecimalPipe,
    RouterLink,
    TranslatePipe,
    PrintExportToolbarComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppConfirmDialogComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './journal-entry-details.component.html',
  styleUrl: './journal-entry-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JournalEntryDetailsComponent extends BaseReportComponent {
  private readonly auth = inject(AuthService);
  private readonly journalApi = inject(JournalEntriesService);
  private readonly branchLookupApi = inject(BranchLookupService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly currencyApi = inject(CurrencyLookupService);
  private readonly partnersApi = inject(PartnersForJournalService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'accounting.journal';

  protected override get reportFileName(): string {
    const detail = this.entry();
    return detail ? `journal-entry-${detail.documentNo}` : 'journal-entry';
  }

  protected readonly JournalEntryStatus = JournalEntryStatus;
  protected readonly JournalEntryPurpose = JournalEntryPurpose;
  protected readonly canReverseJournalEntry = canReverseJournalEntry;
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly entry = signal<JournalEntryDetailDto | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly partnerOptions = signal<DimensionOption[]>([]);
  protected readonly safeOptions = signal<DimensionOption[]>([]);
  protected readonly bankOptions = signal<DimensionOption[]>([]);
  protected readonly confirmVisible = signal(false);
  protected readonly pendingConfirmAction = signal<PendingConfirmAction | null>(null);

  protected readonly pageTitle = computed(() => this.i18n.translate('journalEntryDetails.pageTitle'));

  protected readonly pageDescription = computed(() => this.entry()?.documentNo ?? null);

  protected readonly totalDebit = computed(() => {
    const lines = this.entry()?.lines ?? [];
    return roundMoney(lines.reduce((s, l) => s + l.debit, 0));
  });

  protected readonly totalCredit = computed(() => {
    const lines = this.entry()?.lines ?? [];
    return roundMoney(lines.reduce((s, l) => s + l.credit, 0));
  });

  protected readonly isBalanced = computed(
    () => this.totalDebit() === this.totalCredit() && this.totalDebit() > 0,
  );

  protected readonly hasTreasuryInstrumentLines = computed(() => {
    const e = this.entry();
    if (!e) {
      return false;
    }
    return e.lines.some((line) => journalLineHasTreasuryInstrument(line));
  });

  protected readonly showTreasuryBalanceHint = computed(() => {
    const e = this.entry();
    if (!e) {
      return false;
    }
    return (
      e.status === JournalEntryStatus.Draft &&
      !e.referenceEntityType?.trim() &&
      this.hasTreasuryInstrumentLines()
    );
  });

  protected readonly printColumnFlags = computed(() => {
    const e = this.entry();
    return e ? journalPrintColumnFlags(e) : null;
  });

  protected readonly confirmMessage = computed(() => {
    switch (this.pendingConfirmAction()) {
      case 'post':
        return this.i18n.translate('journalEntryDetails.confirmPost');
      case 'delete':
        return this.i18n.translate('journalEntryDetails.confirmDelete');
      case 'reverse':
        return this.i18n.translate('journalEntryDetails.confirmReverse');
      default:
        return '';
    }
  });

  protected readonly confirmLabel = computed(() => {
    switch (this.pendingConfirmAction()) {
      case 'post':
        return this.i18n.translate('journalEntryDetails.post');
      case 'delete':
        return this.i18n.translate('journalEntryDetails.delete');
      case 'reverse':
        return this.i18n.translate('journalEntryDetails.reverse');
      default:
        return '';
    }
  });

  constructor() {
    super();
    this.branchLookupApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (b) => this.branches.set(b), error: () => this.branches.set([]) });

    this.costCentersApi
      .lookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (c) => this.costCenters.set(c), error: () => this.costCenters.set([]) });

    this.currencyApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (c) => this.currencies.set(c), error: () => this.currencies.set([]) });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      const startWatchingRoute = () => {
        this.route.paramMap
          .pipe(
            map((p) => p.get('publicId')),
            distinctUntilChanged(),
            takeUntilDestroyed(this.destroyRef),
          )
          .subscribe(() => this.loadEntry());
      };

      if (this.auth.user()) {
        startWatchingRoute();
        return;
      }
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => startWatchingRoute(),
        error: () => startWatchingRoute(),
      });
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.edit);
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.delete);
  }

  protected needsRelogin(): boolean {
    return this.auth.needsReloginForApiPermission(JOURNAL_ENTRY_PERMISSIONS.view);
  }

  protected branchName(branchPublicId: string): string {
    const branch = this.branches().find((b) => b.publicId === branchPublicId);
    return branchLookupLabel(branch, this.lang());
  }

  protected formatDate(iso: string): string {
    return formatJournalEntryDate(iso, this.lang());
  }

  protected displayStatusLabel(entry: {
    status: JournalEntryStatus;
    entryPurpose?: JournalEntryPurpose;
  }): string {
    if (entry.entryPurpose === JournalEntryPurpose.Reversal) {
      return this.entryPurposeLabel(entry.entryPurpose);
    }
    return this.statusLabel(entry.status);
  }

  protected statusLabel(status: JournalEntryStatus): string {
    return this.i18n.translate(journalEntryDetailsStatusKey(status));
  }

  protected entryPurposeLabel(purpose: JournalEntryPurpose): string {
    const key = journalEntryPurposeLabelKey(purpose);
    return key ? this.i18n.translate(key) : '';
  }

  protected statusClass(status: JournalEntryStatus): string {
    switch (status) {
      case JournalEntryStatus.Draft:
        return 'jed-badge--draft';
      case JournalEntryStatus.Posted:
        return 'jed-badge--posted';
      case JournalEntryStatus.Reversed:
        return 'jed-badge--reversed';
      case JournalEntryStatus.Cancelled:
        return 'jed-badge--cancelled';
      default:
        return '';
    }
  }

  protected statusSeverity(status: JournalEntryStatus): 'success' | 'info' | 'danger' | 'secondary' {
    switch (status) {
      case JournalEntryStatus.Posted:
        return 'success';
      case JournalEntryStatus.Draft:
        return 'info';
      case JournalEntryStatus.Cancelled:
        return 'danger';
      default:
        return 'secondary';
    }
  }

  protected lineAccountName(line: JournalEntryDetailDto['lines'][number]): string {
    return this.lang() === 'ar' ? line.accountNameAr : line.accountNameEn;
  }

  protected lineCostCenter(line: JournalEntryDetailDto['lines'][number]): string {
    if (!line.costCenterPublicId) {
      return '—';
    }
    const cc = this.costCenters().find((c) => c.publicId === line.costCenterPublicId);
    return costCenterLookupLabel(cc, this.lang()) || '—';
  }

  protected lineCurrency(line: JournalEntryDetailDto['lines'][number]): string {
    return currencyPublicIdLabel(this.currencies(), line.currencyPublicId, line.currencyCode);
  }

  protected linePartner(line: JournalEntryDetailDto['lines'][number]): string {
    return dimensionOptionLabel(this.partnerOptions(), line.partnerPublicId);
  }

  protected lineSafe(line: JournalEntryDetailDto['lines'][number]): string {
    return dimensionOptionLabel(this.safeOptions(), line.safePublicId);
  }

  protected lineBank(line: JournalEntryDetailDto['lines'][number]): string {
    return dimensionOptionLabel(this.bankOptions(), line.bankAccountPublicId);
  }

  protected hasSystemReference(e: JournalEntryDetailDto): boolean {
    return !!(e.referenceEntityType?.trim() || e.referenceEntityId?.trim());
  }

  protected referenceDisplay(e: JournalEntryDetailDto): string {
    const type = e.referenceEntityType?.trim();
    const id = e.referenceEntityId?.trim();
    if (type && id) {
      return `${type} (${id})`;
    }
    return type || id || '—';
  }

  protected journalNotesDisplay(e: JournalEntryDetailDto): string | null {
    const ar = e.notesAr?.trim();
    const en = e.notesEn?.trim();
    if (this.i18n.lang() === 'en') {
      return en || ar || null;
    }
    return ar || en || null;
  }

  protected canLinkReversalEntry(publicId: string | null | undefined): boolean {
    return isGuidLike(publicId);
  }

  protected canLinkReversedEntry(publicId: string | null | undefined): boolean {
    return isGuidLike(publicId);
  }

  protected print(): void {
    if (!this.entry()) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (!this.entry()) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (!this.entry()) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (!this.entry()) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const detail = this.entry()!;
    const flags = journalPrintColumnFlags(detail);
    const filters = [
      { label: this.i18n.translate('journalEntryDetails.metaDocumentNo'), value: detail.documentNo },
      { label: this.i18n.translate('journalEntryDetails.metaDate'), value: this.formatDate(detail.entryDate) },
      { label: this.i18n.translate('journalEntryDetails.metaBranch'), value: this.branchName(detail.branchPublicId) },
      { label: this.i18n.translate('journalEntryManagement.colStatus'), value: this.displayStatusLabel(detail) },
    ];
    if (this.hasSystemReference(detail)) {
      filters.push({
        label: this.i18n.translate('journalEntryDetails.metaReference'),
        value: this.referenceDisplay(detail),
      });
    }
    const notes = this.journalNotesDisplay(detail);
    if (notes) {
      filters.push({
        label: this.i18n.translate('journalEntryDetails.metaNotes'),
        value: notes,
      });
    }
    if (detail.reversedEntryPublicId) {
      filters.push({
        label: this.i18n.translate('journalEntryDetails.metaReversedEntry'),
        value: detail.reversedEntryPublicId,
      });
    }
    const columns: PrintColumnDefinition[] = [
      { key: 'accountCode', header: this.i18n.translate('journalEntryDetails.colAccountCode'), order: 0, visible: true },
      { key: 'accountName', header: this.i18n.translate('journalEntryDetails.colAccountName'), order: 1, visible: true },
      { key: 'costCenter', header: this.i18n.translate('journalEntryDetails.colCostCenter'), order: 2, visible: true },
    ];
    let order = 3;
    if (flags.currency) {
      columns.push({ key: 'currency', header: this.i18n.translate('journalEntryDetails.colCurrency'), order: order++, visible: true });
    }
    if (flags.exchangeRate) {
      columns.push({ key: 'exchangeRate', header: this.i18n.translate('journalEntryDetails.colExchangeRate'), order: order++, visible: true });
    }
    if (flags.partner) {
      columns.push({ key: 'partner', header: this.i18n.translate('journalEntryDetails.colPartner'), order: order++, visible: true });
    }
    if (flags.safe) {
      columns.push({ key: 'safe', header: this.i18n.translate('journalEntryDetails.colSafe'), order: order++, visible: true });
    }
    if (flags.bank) {
      columns.push({ key: 'bank', header: this.i18n.translate('journalEntryDetails.colBank'), order: order++, visible: true });
    }
    columns.push(
      { key: 'debit', header: this.i18n.translate('journalEntryDetails.colDebit'), order: order++, visible: true, align: 'end' },
      { key: 'credit', header: this.i18n.translate('journalEntryDetails.colCredit'), order: order++, visible: true, align: 'end' },
    );
    const rows = detail.lines.map((line) => {
      const cells = [
        line.accountCode,
        this.lineAccountName(line),
        this.lineCostCenter(line),
      ];
      if (flags.currency) {
        cells.push(this.lineCurrency(line));
      }
      if (flags.exchangeRate) {
        cells.push(String(line.exchangeRate));
      }
      if (flags.partner) {
        cells.push(this.linePartner(line));
      }
      if (flags.safe) {
        cells.push(this.lineSafe(line));
      }
      if (flags.bank) {
        cells.push(this.lineBank(line));
      }
      cells.push(line.debit.toFixed(2), line.credit.toFixed(2));
      return { cells };
    });
    const balancedNote = this.isBalanced()
      ? ` (${this.i18n.translate('journalEntryDetails.balanced')})`
      : '';
    return mapTabularReportToDocument({
      title: this.i18n.translate('journalEntryDetails.pageTitle'),
      filters,
      columns,
      rows,
      totals: [
        { label: this.i18n.translate('journalEntryDetails.totalDebit'), value: this.totalDebit().toFixed(2) },
        { label: this.i18n.translate('journalEntryDetails.totalCredit'), value: `${this.totalCredit().toFixed(2)}${balancedNote}` },
      ],
      locale: this.lang() as 'ar' | 'en',
    });
  }

  protected postEntry(): void {
    const detail = this.entry();
    if (!detail || !this.hasEditPermission()) {
      return;
    }
    this.pendingConfirmAction.set('post');
    this.confirmVisible.set(true);
  }

  protected deleteEntry(): void {
    const detail = this.entry();
    if (!detail || !this.hasDeletePermission()) {
      return;
    }
    this.pendingConfirmAction.set('delete');
    this.confirmVisible.set(true);
  }

  protected reverseEntry(): void {
    const detail = this.entry();
    if (!detail || !this.hasEditPermission() || !canReverseJournalEntry(detail)) {
      return;
    }
    if (this.busy()) {
      return;
    }
    this.pendingConfirmAction.set('reverse');
    this.confirmVisible.set(true);
  }

  protected executeConfirm(): void {
    const action = this.pendingConfirmAction();
    const detail = this.entry();
    if (!action || !detail) {
      return;
    }
    if (action === 'post') {
      this.runAction(() => this.journalApi.post(detail.publicId), () => {
        this.clearConfirm();
        this.loadEntry();
      });
      return;
    }
    if (action === 'delete') {
      this.runAction(
        () => this.journalApi.delete(detail.publicId),
        () => {
          this.clearConfirm();
          void this.router.navigate(['/app/journal-entries']);
        },
      );
      return;
    }
    this.executeReverse(detail);
  }

  protected closeConfirm(): void {
    if (this.busy()) {
      return;
    }
    this.clearConfirm();
  }

  private clearConfirm(): void {
    this.confirmVisible.set(false);
    this.pendingConfirmAction.set(null);
  }

  private executeReverse(detail: JournalEntryDetailDto): void {
    this.busy.set(true);
    this.error.set(null);
    this.journalApi
      .reverse(detail.publicId, toApiDateTime(todayInputDateValue()))
      .pipe(
        catchError((err) => {
          this.error.set(this.formatError(err));
          return of(null);
        }),
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((newId) => {
        if (newId) {
          this.clearConfirm();
          void this.router.navigate(['/app/journal-entries', newId]);
        }
      });
  }

  protected editEntry(): void {
    const detail = this.entry();
    if (detail) {
      void this.router.navigate(['/app/journal-entries', detail.publicId, 'edit']);
    }
  }

  private loadDimensionLookups(branchPublicId: string): void {
    const lang = this.lang();
    forkJoin({
      partners: this.partnersApi.listForJournal().pipe(catchError(() => of([]))),
      safes: this.safesApi.lookup(branchPublicId).pipe(catchError(() => of([]))),
      banks: this.banksApi.lookup().pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ partners, safes, banks }) => {
        const indexes = buildJournalLineDimensionIndexes(partners, safes, banks, lang);
        this.partnerOptions.set([...indexes.partnersByLedger.values()].flat());
        this.safeOptions.set([...indexes.safesByLedger.values()].flat());
        this.bankOptions.set([...indexes.banksByLedger.values()].flat());
      });
  }

  private loadEntry(): void {
    const publicId = this.route.snapshot.paramMap.get('publicId');
    if (!publicId || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    if (this.auth.needsReloginForApiPermission(JOURNAL_ENTRY_PERMISSIONS.view)) {
      this.error.set(this.i18n.translate('journalEntryDetails.staleSessionRelogin'));
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.journalApi
      .getByPublicId(publicId)
      .pipe(
        catchError((err) => {
          this.error.set(this.formatError(err));
          this.entry.set(null);
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((detail) => {
        this.entry.set(detail);
        if (detail?.branchPublicId) {
          this.loadDimensionLookups(detail.branchPublicId);
        }
      });
  }

  private runAction(action: () => ReturnType<JournalEntriesService['post']>, onSuccess: () => void): void {
    this.busy.set(true);
    this.error.set(null);
    action()
      .pipe(
        map(() => true),
        catchError((err) => {
          this.error.set(this.formatError(err));
          return of(false);
        }),
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((ok) => {
        if (ok) {
          onSuccess();
        }
      });
  }

  private formatError(err: unknown): string {
    if (err instanceof HttpErrorResponse && err.status === 404) {
      return this.i18n.translate('journalEntryDetails.notFound');
    }
    return formatJournalEntryApiError(err, this.i18n, this.auth, 'journalEntryDetails');
  }
}
