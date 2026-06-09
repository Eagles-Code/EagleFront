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
import { I18nService } from '../../../core/i18n/i18n.service';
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
import {
  journalPrintColumnFlags,
  openJournalEntryPrintWindow,
} from '../journal-entry-print.util';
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
  roundMoney,
  toApiDateTime,
  todayInputDateValue,
} from '../journal-entry.utils';

@Component({
  selector: 'app-journal-entry-details',
  imports: [DecimalPipe, RouterLink, TranslatePipe],
  templateUrl: './journal-entry-details.component.html',
  styleUrl: './journal-entry-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JournalEntryDetailsComponent {
  protected readonly i18n = inject(I18nService);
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

  protected readonly lang = this.i18n.lang;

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

  constructor() {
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

  protected canLinkReversalEntry(publicId: string | null | undefined): boolean {
    return isGuidLike(publicId);
  }

  protected canLinkReversedEntry(publicId: string | null | undefined): boolean {
    return isGuidLike(publicId);
  }

  protected print(): void {
    const detail = this.entry();
    if (!detail) {
      return;
    }
    const flags = journalPrintColumnFlags(detail);
    const refLabel = this.hasSystemReference(detail)
      ? this.i18n.translate('journalEntryDetails.metaReference')
      : undefined;
    openJournalEntryPrintWindow(
      detail,
      {
        title: this.i18n.translate('journalEntryDetails.pageTitle'),
        documentNoLabel: this.i18n.translate('journalEntryDetails.metaDocumentNo'),
        entryDateLabel: this.i18n.translate('journalEntryDetails.metaDate'),
        branchLabel: this.i18n.translate('journalEntryDetails.metaBranch'),
        statusLabel: this.i18n.translate('journalEntryManagement.colStatus'),
        entryDateValue: this.formatDate(detail.entryDate),
        branchValue: this.branchName(detail.branchPublicId),
        statusValue: this.displayStatusLabel(detail),
        referenceLabel: refLabel,
        referenceValue: refLabel ? this.referenceDisplay(detail) : undefined,
        reversedEntryLabel: detail.reversedEntryPublicId
          ? this.i18n.translate('journalEntryDetails.metaReversedEntry')
          : undefined,
        reversedEntryValue: detail.reversedEntryPublicId ?? undefined,
        totalDebit: this.i18n.translate('journalEntryDetails.totalDebit'),
        totalCredit: this.i18n.translate('journalEntryDetails.totalCredit'),
        colAccountCode: this.i18n.translate('journalEntryDetails.colAccountCode'),
        colAccountName: this.i18n.translate('journalEntryDetails.colAccountName'),
        colCostCenter: this.i18n.translate('journalEntryDetails.colCostCenter'),
        colCurrency: this.i18n.translate('journalEntryDetails.colCurrency'),
        colExchangeRate: this.i18n.translate('journalEntryDetails.colExchangeRate'),
        colPartner: this.i18n.translate('journalEntryDetails.colPartner'),
        colSafe: this.i18n.translate('journalEntryDetails.colSafe'),
        colBank: this.i18n.translate('journalEntryDetails.colBank'),
        colDebit: this.i18n.translate('journalEntryDetails.colDebit'),
        colCredit: this.i18n.translate('journalEntryDetails.colCredit'),
        balanced: this.i18n.translate('journalEntryDetails.balanced'),
      },
      (line) => ({
        accountCode: line.accountCode,
        accountName: this.lineAccountName(line),
        costCenter: this.lineCostCenter(line),
        currency: this.lineCurrency(line),
        exchangeRate: String(line.exchangeRate),
        partner: this.linePartner(line),
        safe: this.lineSafe(line),
        bank: this.lineBank(line),
      }),
      { debit: this.totalDebit(), credit: this.totalCredit() },
      this.lang(),
      flags,
    );
  }

  protected postEntry(): void {
    const detail = this.entry();
    if (!detail || !this.hasEditPermission()) {
      return;
    }
    if (!confirm(this.i18n.translate('journalEntryDetails.confirmPost'))) {
      return;
    }
    this.runAction(() => this.journalApi.post(detail.publicId), () => this.loadEntry());
  }

  protected deleteEntry(): void {
    const detail = this.entry();
    if (!detail || !this.hasDeletePermission()) {
      return;
    }
    if (!confirm(this.i18n.translate('journalEntryDetails.confirmDelete'))) {
      return;
    }
    this.runAction(
      () => this.journalApi.delete(detail.publicId),
      () => void this.router.navigate(['/app/journal-entries']),
    );
  }

  protected reverseEntry(): void {
    const detail = this.entry();
    if (!detail || !this.hasEditPermission() || !canReverseJournalEntry(detail)) {
      return;
    }
    if (this.busy()) {
      return;
    }
    if (!confirm(this.i18n.translate('journalEntryDetails.confirmReverse'))) {
      return;
    }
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
