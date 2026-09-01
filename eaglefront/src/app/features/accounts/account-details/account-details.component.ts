import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { CurrencyAmountOnlyPipe } from '../../../core/currency';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { AccountDetailDto, GeneralLedgerRowDto } from '../../../core/models/account.model';
import {
  accountCurrencyCode,
  accountCurrencyDisplay,
  buildCurrencyLookupMap,
} from '../account-currency.util';
import { accountDisplayName, accountNatureLabelKey, accountTypeLabelKey } from '../account-tree.util';
import { accountsAppPath, isAccountPublicId } from '../accounts.routes';

const PAGE_SIZE = 10;

function currentMonthDateRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const mm = String(m + 1).padStart(2, '0');
  const lastDay = new Date(y, m + 1, 0).getDate();
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function todayDateOnly(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface LedgerTableRow extends GeneralLedgerRowDto {
  runningBalance: number;
}

@Component({
  selector: 'app-account-details',
  imports: [TranslatePipe, RouterLink, DecimalPipe,
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './account-details.component.html',
  styleUrl: './account-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountDetailsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly accountsApi = inject(AccountsService);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly lang = this.i18n.lang;
  protected readonly loading = signal(true);
  protected readonly deleting = signal(false);  protected readonly detail = signal<AccountDetailDto | null>(null);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly currencyLookupMap = computed(() => buildCurrencyLookupMap(this.currencies()));
  protected readonly netBalance = signal<number | null>(null);
  protected readonly ledgerRows = signal<LedgerTableRow[]>([]);
  protected readonly ledgerPage = signal(1);

  protected readonly accountTitle = computed(() => {
    const d = this.detail();
    if (!d) {
      return '';
    }
    return accountDisplayName(d, this.lang());
  });

  protected readonly linkedCurrencyLabel = computed(() => {
    const d = this.detail();
    if (!d) {
      return null;
    }
    return accountCurrencyDisplay(d, this.currencyLookupMap(), this.lang());
  });

  protected readonly linkedCurrencyCode = computed(() => {
    const d = this.detail();
    if (!d) {
      return null;
    }
    return accountCurrencyCode(d, this.currencyLookupMap());
  });

  protected readonly parentLabel = computed(() => {
    const d = this.detail();
    if (!d?.parentAccountPublicId) {
      return null;
    }
    const code = d.parentAccountCode?.trim();
    return code || d.parentAccountPublicId;
  });

  protected readonly pagedLedger = computed(() => {
    const page = this.ledgerPage();
    const start = (page - 1) * PAGE_SIZE;
    return this.ledgerRows().slice(start, start + PAGE_SIZE);
  });

  protected readonly ledgerTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.ledgerRows().length / PAGE_SIZE)),
  );

  protected readonly ledgerPageNumbers = computed(() => {
    const total = this.ledgerTotalPages();
    const current = this.ledgerPage();
    const pages: number[] = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(total, start + 4);
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('accountDetails.noPermission'), 'account-details-perm-0');
      }
    });

    const publicId = this.route.snapshot.paramMap.get('publicId');
    if (!isAccountPublicId(publicId)) {
      void this.router.navigateByUrl(accountsAppPath(), { replaceUrl: true });
      return;
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadAll(publicId!);
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.Account.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Accounting.Account.Edit');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Accounting.Account.Delete');
  }

  protected canLoadReports(): boolean {
    return !!this.tokenStore.getBranchPublicId() && this.auth.hasPermission('Accounting.Journal.View');
  }

  protected hasBranch(): boolean {
    return !!this.tokenStore.getBranchPublicId();
  }

  protected accountTypeLabel(d: AccountDetailDto): string {
    return this.i18n.translate(accountTypeLabelKey(d.accountType));
  }

  protected accountNatureLabel(d: AccountDetailDto): string {
    return this.i18n.translate(accountNatureLabelKey(d.nature));
  }

  protected formatEntryDate(iso: string): string {
    if (!iso) {
      return '—';
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      return iso.slice(0, 10);
    }
    return d.toLocaleDateString(this.lang() === 'ar' ? 'ar-EG' : 'en-US');
  }

  protected ledgerAccountName(row: GeneralLedgerRowDto): string {
    const ar = row.accountNameAr?.trim();
    const en = row.accountNameEn?.trim();
    if (this.lang() === 'ar') {
      return ar || en || row.accountCode;
    }
    return en || ar || row.accountCode;
  }

  protected openEdit(): void {
    const d = this.detail();
    if (d) {
      void this.router.navigateByUrl(accountsAppPath(`${d.publicId}/edit`));
    }
  }

  protected confirmDelete(): void {
    const d = this.detail();
    if (!d || !this.hasDeletePermission() || d.isSystem) {
      return;
    }
    if (!confirm(this.i18n.translate('accountDetails.confirmDelete'))) {
      return;
    }
    this.deleting.set(true);
    this.accountsApi
      .delete(d.publicId)
      .pipe(finalize(() => this.deleting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl(accountsAppPath()),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected setLedgerPage(page: number): void {
    const total = this.ledgerTotalPages();
    const next = Math.min(Math.max(1, page), total);
    this.ledgerPage.set(next);
  }

  private loadAll(publicId: string): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);    const branchId = this.tokenStore.getBranchPublicId();
    const range = currentMonthDateRange();
    const canReports = this.canLoadReports() && !!branchId;

    forkJoin({
      detail: this.accountsApi.getByPublicId(publicId),
      currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
      trial: canReports
        ? this.reportsApi.getTrialBalance(branchId!, todayDateOnly()).pipe(catchError(() => of([])))
        : of([]),
      ledger: canReports
        ? this.reportsApi
            .getGeneralLedger(branchId!, range.from, range.to, publicId)
            .pipe(catchError(() => of([])))
        : of([]),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, currencies, trial, ledger }) => {
          this.detail.set(detail);
          this.currencies.set(currencies);
          const trialRow = trial.find((r) => r.accountPublicId === detail.publicId);
          this.netBalance.set(trialRow?.netBalance ?? null);
          this.ledgerRows.set(this.buildLedgerWithBalance(ledger, trialRow?.netBalance ?? 0));
          this.ledgerPage.set(1);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private buildLedgerWithBalance(rows: GeneralLedgerRowDto[], closingBalance: number): LedgerTableRow[] {
    if (!rows.length) {
      return [];
    }
    const totalDebit = rows.reduce((s, r) => s + r.debit, 0);
    const totalCredit = rows.reduce((s, r) => s + r.credit, 0);
    const opening = closingBalance - (totalDebit - totalCredit);
    let running = opening;
    return rows.map((row) => {
      running += row.debit - row.credit;
      return { ...row, runningBalance: running };
    });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      const code = err.errors?.[0];
      if (typeof code === 'string') {
        const key = `accountForm.errors.${code.replace(/\./g, '_')}`;
        const translated = this.i18n.translate(key);
        if (translated !== key) {
          return translated;
        }
      }
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('accountDetails.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
