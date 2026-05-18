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
import { catchError, finalize, of } from 'rxjs';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { JournalEntriesService } from '../../../core/accounting/journal-entries.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import {
  JournalEntryStatus,
  type JournalEntryDetailDto,
} from '../../../core/models/journal-entry.model';
import { openJournalEntryPrintWindow } from '../journal-entry-print.util';
import {
  branchLookupLabel,
  costCenterLookupLabel,
  formatJournalEntryApiError,
  formatJournalEntryDate,
  journalEntryDetailsStatusKey,
  roundMoney,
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
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly JournalEntryStatus = JournalEntryStatus;
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly entry = signal<JournalEntryDetailDto | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);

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

  constructor() {
    this.branchLookupApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (b) => this.branches.set(b), error: () => this.branches.set([]) });

    this.costCentersApi
      .lookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (c) => this.costCenters.set(c), error: () => this.costCenters.set([]) });

    afterNextRender(() => this.ensureUserThenLoad());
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

  protected statusLabel(status: JournalEntryStatus): string {
    return this.i18n.translate(journalEntryDetailsStatusKey(status));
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

  protected print(): void {
    const detail = this.entry();
    if (!detail) {
      return;
    }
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
        statusValue: this.statusLabel(detail.status),
        totalDebit: this.i18n.translate('journalEntryDetails.totalDebit'),
        totalCredit: this.i18n.translate('journalEntryDetails.totalCredit'),
        colAccountCode: this.i18n.translate('journalEntryDetails.colAccountCode'),
        colAccountName: this.i18n.translate('journalEntryDetails.colAccountName'),
        colCostCenter: this.i18n.translate('journalEntryDetails.colCostCenter'),
        colDebit: this.i18n.translate('journalEntryDetails.colDebit'),
        colCredit: this.i18n.translate('journalEntryDetails.colCredit'),
        balanced: this.i18n.translate('journalEntryDetails.balanced'),
      },
      (line) => ({
        accountCode: line.accountCode,
        accountName: this.lineAccountName(line),
        costCenter: this.lineCostCenter(line),
      }),
      { debit: this.totalDebit(), credit: this.totalCredit() },
      this.lang(),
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
    if (!detail || !this.hasEditPermission()) {
      return;
    }
    if (!confirm(this.i18n.translate('journalEntryDetails.confirmReverse'))) {
      return;
    }
    this.busy.set(true);
    this.journalApi
      .reverse(detail.publicId)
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

  private ensureUserThenLoad(): void {
    const load = () => this.loadEntry();
    if (this.auth.user()) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => load(),
      error: () => load(),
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
      .subscribe((detail) => this.entry.set(detail));
  }

  private runAction(action: () => ReturnType<JournalEntriesService['post']>, onSuccess: () => void): void {
    this.busy.set(true);
    action()
      .pipe(
        catchError((err) => {
          this.error.set(this.formatError(err));
          return of(undefined);
        }),
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => onSuccess());
  }

  private formatError(err: unknown): string {
    if (err instanceof HttpErrorResponse && err.status === 404) {
      return this.i18n.translate('journalEntryDetails.notFound');
    }
    return formatJournalEntryApiError(err, this.i18n, this.auth, 'journalEntryDetails');
  }
}
