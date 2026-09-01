import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { DecimalFormatPipe } from '../../../core/currency';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, merge, of, switchMap } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import { JournalEntriesService } from '../../../core/accounting/journal-entries.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { CurrencyExchangeRatesService } from '../../../core/currencies/currency-exchange-rates.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';
import { PartnersForJournalService } from '../../../core/partners/partners-for-journal.service';
import { BankAccountsLookupService } from '../../../core/treasury/bank-accounts-lookup.service';
import { SafesLookupService } from '../../../core/treasury/safes-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountChartRowDto } from '../../../core/models/account.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import {
  JournalEntryStatus,
  type JournalEntryDetailDto,
  type JournalEntryLineInput,
  type JournalEntryUpsertPayload,
} from '../../../core/models/journal-entry.model';
import {
  accountChartLabel,
  buildJournalLineDimensionIndexes,
  hasAnyLineDimensionColumns,
  lineDimensionsValid,
  pruneLineDimensionsForAccount,
  resolveLineDimensions,
  type JournalLineDimensionIndexes,
  type ResolvedLineDimensions,
} from '../journal-line-dimensions.util';
import {
  branchLookupLabel,
  costCenterLookupLabel,
  currencyLookupLabel,
  formatJournalEntryApiError,
  journalLineHasTreasuryInstrument,
  roundMoney,
  todayInputDateValue,
  toApiDateTime,
  toInputDateValue,
} from '../journal-entry.utils';

export type CostCenterCoverage = 'none' | 'partial' | 'all';

function emptyLineGroup(fb: FormBuilder, currencyPublicId: string): FormGroup {
  return fb.nonNullable.group({
    accountPublicId: ['', Validators.required],
    costCenterPublicId: [''],
    partnerPublicId: [''],
    safePublicId: [''],
    bankAccountPublicId: [''],
    debit: [0, [Validators.min(0)]],
    credit: [0, [Validators.min(0)]],
    currencyPublicId: [currencyPublicId, Validators.required],
    exchangeRate: [1, [Validators.required, Validators.min(0.0001)]],
  });
}

@Component({
  selector: 'app-add-edit-journal-entry',
  imports: [DecimalPipe, ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent,
    AppDateInputComponent,
  
    DecimalFormatPipe,
  ],
  templateUrl: './add-edit-journal-entry.component.html',
  styleUrl: './add-edit-journal-entry.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditJournalEntryComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly journalApi = inject(JournalEntriesService);
  private readonly accountsApi = inject(AccountsService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly currencyApi = inject(CurrencyLookupService);
  private readonly exchangeRatesApi = inject(CurrencyExchangeRatesService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly branchLookupApi = inject(BranchLookupService);
  private readonly partnersApi = inject(PartnersForJournalService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);

  protected readonly lang = this.i18n.lang;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly journalEntryDateErrors = {
    required: 'journalEntryForm.validation.entryDateRequired',
  };
  protected readonly journalBaseCurrencyErrors = {
    required: 'journalEntryForm.validation.baseCurrencyRequired',
  };
  protected readonly journalAccountErrors = {
    required: 'journalEntryForm.validation.accountRequired',
  };
  protected readonly journalCurrencyErrors = {
    required: 'journalEntryForm.validation.currencyRequired',
  };
  protected readonly journalExchangeRateErrors = {
    required: 'journalEntryForm.validation.exchangeRateRequired',
    min: 'journalEntryForm.validation.exchangeRateMin',
  };
  protected readonly journalAmountErrors = {
    min: 'journalEntryForm.validation.amountMin',
  };  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly postingAccounts = signal<AccountChartRowDto[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly dimensionIndexes = signal<JournalLineDimensionIndexes>({
    partnersByLedger: new Map(),
    safesByLedger: new Map(),
    banksByLedger: new Map(),
  });

  protected readonly headerForm = this.fb.group({
    documentNo: [{ value: '', disabled: true }],
    entryDate: ['', Validators.required],
    branchPublicId: ['', Validators.required],
    baseCurrencyPublicId: ['', Validators.required],
  });

  protected readonly linesForm = this.fb.nonNullable.array<FormGroup>([]);

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'journalEntryForm.pageTitleCreate' : 'journalEntryForm.pageTitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'journalEntryForm.breadcrumbCreate' : 'journalEntryForm.breadcrumbEdit',
  );

  protected readonly formTick = signal(0);

  private readonly accountById = computed(() => {
    const map = new Map<string, AccountChartRowDto>();
    for (const a of this.postingAccounts()) {
      map.set(a.publicId, a);
    }
    return map;
  });

  protected readonly dimensionColumns = computed(() =>
    hasAnyLineDimensionColumns(this.dimensionIndexes()),
  );

  protected readonly showCurrencyColumn = computed(() => {
    this.formTick();
    const base = this.headerForm.controls.baseCurrencyPublicId.value?.trim() ?? '';
    const byId = this.accountById();
    return this.linesForm.controls.some((g) => {
      const accountId = String(g.get('accountPublicId')?.value ?? '').trim();
      const account = byId.get(accountId);
      const resolved = resolveLineDimensions(accountId, account, base, this.dimensionIndexes());
      return resolved.showLineCurrency;
    });
  });

  protected readonly totalDebit = computed(() => {
    this.formTick();
    let sum = 0;
    for (const line of this.linesForm.controls) {
      sum += Number(line.get('debit')?.value) || 0;
    }
    return roundMoney(sum);
  });

  protected readonly totalCredit = computed(() => {
    this.formTick();
    let sum = 0;
    for (const line of this.linesForm.controls) {
      sum += Number(line.get('credit')?.value) || 0;
    }
    return roundMoney(sum);
  });

  protected readonly totalFunctionalDebit = computed(() => {
    this.formTick();
    let sum = 0;
    for (const line of this.linesForm.controls) {
      const debit = Number(line.get('debit')?.value) || 0;
      const rate = Number(line.get('exchangeRate')?.value) || 1;
      sum += debit * rate;
    }
    return roundMoney(sum);
  });

  protected readonly totalFunctionalCredit = computed(() => {
    this.formTick();
    let sum = 0;
    for (const line of this.linesForm.controls) {
      const credit = Number(line.get('credit')?.value) || 0;
      const rate = Number(line.get('exchangeRate')?.value) || 1;
      sum += credit * rate;
    }
    return roundMoney(sum);
  });

  protected readonly functionalDifference = computed(() =>
    roundMoney(Math.abs(this.totalFunctionalDebit() - this.totalFunctionalCredit())),
  );

  protected readonly difference = computed(() => this.functionalDifference());

  protected readonly isBalanced = computed(
    () =>
      this.totalFunctionalDebit() === this.totalFunctionalCredit() &&
      this.totalFunctionalDebit() > 0,
  );

  protected readonly showBaseCurrencyTotals = computed(
    () => this.showCurrencyColumn() || this.totalDebit() !== this.totalFunctionalDebit(),
  );

  protected readonly baseCurrencyTotalsLabel = computed(() => {
    this.lang();
    return this.i18n.translate('journalEntryForm.baseCurrencyTotalsLabel', {
      currency: this.baseCurrencyCode(),
    });
  });

  protected readonly hasTreasuryInstrumentLines = computed(() => {
    this.formTick();
    return this.linesForm.controls.some((g) =>
      journalLineHasTreasuryInstrument({
        safePublicId: String(g.get('safePublicId')?.value ?? ''),
        bankAccountPublicId: String(g.get('bankAccountPublicId')?.value ?? ''),
      }),
    );
  });

  protected readonly allAccountsValid = computed(() => {
    this.formTick();
    const byId = this.accountById();
    return this.linesForm.controls.every((g) => {
      const id = String(g.get('accountPublicId')?.value ?? '').trim();
      if (!id) {
        return false;
      }
      const account = byId.get(id);
      return !!account?.allowPosting;
    });
  });

  protected readonly allLinesAmountsValid = computed(() => {
    this.formTick();
    return this.linesForm.controls.every((g) => {
      const debit = roundMoney(Number(g.get('debit')?.value) || 0);
      const credit = roundMoney(Number(g.get('credit')?.value) || 0);
      const hasDebit = debit > 0;
      const hasCredit = credit > 0;
      return (hasDebit || hasCredit) && !(hasDebit && hasCredit);
    });
  });

  protected readonly allLineDimensionsValid = computed(() => {
    this.formTick();
    const base = this.headerForm.controls.baseCurrencyPublicId.value?.trim() ?? '';
    const byId = this.accountById();
    return this.linesForm.controls.every((g) => {
      const accountId = String(g.get('accountPublicId')?.value ?? '').trim();
      if (!accountId) {
        return true;
      }
      const resolved = resolveLineDimensions(
        accountId,
        byId.get(accountId),
        base,
        this.dimensionIndexes(),
      );
      return lineDimensionsValid(resolved, {
        partnerPublicId: String(g.get('partnerPublicId')?.value ?? ''),
        safePublicId: String(g.get('safePublicId')?.value ?? ''),
        bankAccountPublicId: String(g.get('bankAccountPublicId')?.value ?? ''),
      });
    });
  });

  protected readonly costCenterCoverage = computed((): CostCenterCoverage => {
    this.formTick();
    const lines = this.linesForm.controls;
    if (lines.length === 0) {
      return 'none';
    }
    let withCc = 0;
    for (const g of lines) {
      if (String(g.get('costCenterPublicId')?.value ?? '').trim()) {
        withCc += 1;
      }
    }
    if (withCc === 0) {
      return 'none';
    }
    if (withCc === lines.length) {
      return 'all';
    }
    return 'partial';
  });

  protected readonly costCenterVerifyKey = computed(() => {
    const state = this.costCenterCoverage();
    if (state === 'all') {
      return 'journalEntryForm.verifyCostCenterAll';
    }
    if (state === 'partial') {
      return 'journalEntryForm.verifyCostCenterPartial';
    }
    return 'journalEntryForm.verifyCostCenterNone';
  });

  protected readonly baseCurrencyCode = computed(() => {
    this.formTick();
    const id = this.headerForm.controls.baseCurrencyPublicId.value?.trim();
    const currency = this.currencies().find((c) => c.publicId === id);
    return currencyLookupLabel(currency);
  });

  protected readonly totalsLabel = computed(() => {
    this.lang();
    return this.i18n.translate('journalEntryForm.totalsLabelWithCurrency', {
      currency: this.baseCurrencyCode(),
    });
  });

  protected readonly canSave = computed(
    () =>
      !this.saving() &&
      this.headerForm.valid &&
      this.linesForm.length >= 2 &&
      this.isBalanced() &&
      this.allAccountsValid() &&
      this.allLinesAmountsValid() &&
      this.allLineDimensionsValid() &&
      !!(this.headerForm.getRawValue().branchPublicId?.trim()),
  );

  protected readonly branchLabel = computed(() => {
    this.formTick();
    const id = this.headerForm.controls.branchPublicId.value;
    const branch = this.branches().find((b) => b.publicId === id);
    return branchLookupLabel(branch, this.lang());
  });

  constructor() {
    this.headerForm.controls.entryDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.onEntryDateChange());

    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('journalEntryForm.noPermission'), 'add-edit-journal-entry-perm-0');
      }
      if (!this.hasBranchContext()) {
        toastPermissionWarning(this.toast, this.i18n.translate('journalEntryForm.noBranch'), 'add-edit-journal-entry-perm-1');
      }
      if (this.needsRelogin()) {
        toastPermissionWarning(this.toast, this.i18n.translate('journalEntryForm.staleSessionRelogin'), 'add-edit-journal-entry-perm-2');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid);

    const branchId = this.tokenStore.getBranchPublicId() ?? '';
    if (this.isCreate()) {
      this.setHeaderField('documentNo', this.i18n.translate('journalEntryForm.documentNoAuto'));
      this.headerForm.patchValue({
        branchPublicId: branchId,
        entryDate: todayInputDateValue(),
      });
    } else {
      this.headerForm.patchValue({ branchPublicId: branchId });
    }

    merge(this.headerForm.valueChanges, this.linesForm.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.formTick.update((n) => n + 1));

    forkJoin({
      chart: this.accountsApi.getChart(true),
      costCenters: this.costCentersApi.lookup(),
      currencyCtx: this.currencyApi.getLookup().pipe(
        catchError(() => of([] as CodeLookupItem[])),
        switchMap((list) => this.reportCurrency.prepareDocumentCurrencyContext(list)),
        catchError(() =>
          of({
            currencies: [] as CodeLookupItem[],
            orgDetail: null,
            defaultCurrency: null as CodeLookupItem | null,
          }),
        ),
      ),
      branches: this.branchLookupApi.getLookup(),
      partners: this.partnersApi.listForJournal().pipe(catchError(() => of([]))),
      safes: this.safesApi.lookup(branchId).pipe(catchError(() => of([]))),
      banks: this.banksApi.lookup().pipe(catchError(() => of([]))),
    })
      .pipe(
        catchError(() =>
          of({
            chart: [] as AccountChartRowDto[],
            costCenters: [] as CostCenterLookupDto[],
            currencyCtx: {
              currencies: [] as CodeLookupItem[],
              orgDetail: null,
              defaultCurrency: null as CodeLookupItem | null,
            },
            branches: [] as BranchLookupItem[],
            partners: [],
            safes: [],
            banks: [],
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ chart, costCenters, currencyCtx, branches, partners, safes, banks }) => {
        this.postingAccounts.set(
          chart.filter((a) => a.isLeaf && a.allowPosting && a.isActive),
        );
        this.costCenters.set(costCenters);
        this.currencies.set(currencyCtx.currencies);
        this.branches.set(branches);
        this.dimensionIndexes.set(
          buildJournalLineDimensionIndexes(partners, safes, banks, this.lang()),
        );
        const defaultCur =
          currencyCtx.defaultCurrency?.publicId ?? currencyCtx.currencies[0]?.publicId ?? '';
        this.headerForm.patchValue({ baseCurrencyPublicId: defaultCur });

        if (this.isCreate()) {
          this.addLine();
          this.addLine();
          this.loading.set(false);
          return;
        }

        if (!pid) {
          this.loading.set(false);
          return;
        }

        this.journalApi
          .getByPublicId(pid)
          .pipe(
            catchError((err) => {
              this.error.set(this.formatError(err));
              return of(null);
            }),
            finalize(() => this.loading.set(false)),
            takeUntilDestroyed(this.destroyRef),
          )
          .subscribe((detail) => {
            if (!detail) {
              return;
            }
            if (detail.status !== JournalEntryStatus.Draft) {
              this.error.set(this.i18n.translate('journalEntryForm.notDraftRedirect'));
              void this.router.navigate(['/app/journal-entries', detail.publicId]);
              return;
            }
            this.patchFromDetail(detail, defaultCur);
          });
      });
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.create);
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.edit);
  }

  protected hasPermission(): boolean {
    return this.isCreate() ? this.hasCreatePermission() : this.hasEditPermission();
  }

  protected needsRelogin(): boolean {
    const perm = this.isCreate() ? JOURNAL_ENTRY_PERMISSIONS.create : JOURNAL_ENTRY_PERMISSIONS.edit;
    return this.hasPermission() && this.auth.needsReloginForApiPermission(perm);
  }

  protected hasBranchContext(): boolean {
    return !!(this.headerForm.getRawValue().branchPublicId?.trim());
  }

  protected accountOptions(): { value: string; label: string }[] {
    const lang = this.lang();
    return this.postingAccounts().map((a) => ({
      value: a.publicId,
      label: accountChartLabel(a, lang),
    }));
  }

  protected costCenterOptions(): { value: string; label: string }[] {
    const lang = this.lang();
    return [
      { value: '', label: this.i18n.translate('journalEntryForm.costCenterNone') },
      ...this.costCenters().map((cc) => ({
        value: cc.publicId,
        label: costCenterLookupLabel(cc, lang),
      })),
    ];
  }

  protected currencyOptions(): { value: string; label: string }[] {
    const lang = this.lang();
    return this.currencies().map((c) => {
      const name = lang === 'ar' ? c.nameAr : c.nameEn;
      const code = c.code?.trim();
      const label = code && name ? `${name} (${code})` : code || name || '—';
      return { value: c.publicId, label };
    });
  }

  protected lineDimensions(index: number): ResolvedLineDimensions {
    this.formTick();
    const group = this.linesForm.at(index);
    const accountId = String(group.get('accountPublicId')?.value ?? '').trim();
    const base = this.headerForm.controls.baseCurrencyPublicId.value?.trim() ?? '';
    return resolveLineDimensions(
      accountId,
      this.accountById().get(accountId),
      base,
      this.dimensionIndexes(),
    );
  }

  protected dimensionSelectOptions(
    options: ResolvedLineDimensions['partnerOptions'],
  ): { value: string; label: string }[] {
    return [
      { value: '', label: this.i18n.translate('journalEntryForm.dimensionPlaceholder') },
      ...options.map((o) => ({ value: o.publicId, label: o.label })),
    ];
  }

  protected lineIndexLabel(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  protected lineTableLabelColspan(): number {
    let cols = 3;
    const dim = this.dimensionColumns();
    if (dim.partner) {
      cols += 1;
    }
    if (dim.safe) {
      cols += 1;
    }
    if (dim.bank) {
      cols += 1;
    }
    if (this.showCurrencyColumn()) {
      cols += 2;
    }
    return cols;
  }

  protected onBaseCurrencyChange(): void {
    const currencyId = this.headerForm.controls.baseCurrencyPublicId.value?.trim() ?? '';
    if (currencyId) {
      for (let i = 0; i < this.linesForm.length; i++) {
        this.applyAccountToLine(i);
        this.fetchExchangeRateForLine(i);
      }
    }
    this.formTick.update((n) => n + 1);
  }

  protected onEntryDateChange(): void {
    for (let i = 0; i < this.linesForm.length; i++) {
      this.fetchExchangeRateForLine(i);
    }
    this.formTick.update((n) => n + 1);
  }

  protected onLineCurrencyChange(index: number): void {
    this.fetchExchangeRateForLine(index);
    this.formTick.update((n) => n + 1);
  }

  protected onAccountChange(index: number): void {
    const group = this.linesForm.at(index);
    group.patchValue({ partnerPublicId: '' }, { emitEvent: false });
    this.applyAccountToLine(index);
    this.formTick.update((n) => n + 1);
  }

  protected addLine(): void {
    const currencyId =
      this.headerForm.controls.baseCurrencyPublicId.value?.trim() ||
      this.currencies()[0]?.publicId ||
      '';
    this.linesForm.push(emptyLineGroup(this.fb, currencyId));
    this.formTick.update((n) => n + 1);
  }

  protected removeLine(index: number): void {
    if (this.linesForm.length <= 2) {
      return;
    }
    this.linesForm.removeAt(index);
    this.formTick.update((n) => n + 1);
  }

  protected onDebitInput(index: number): void {
    const group = this.linesForm.at(index);
    const debit = Number(group.get('debit')?.value) || 0;
    if (debit > 0) {
      group.patchValue({ credit: 0 }, { emitEvent: false });
    }
    this.formTick.update((n) => n + 1);
  }

  protected onCreditInput(index: number): void {
    const group = this.linesForm.at(index);
    const credit = Number(group.get('credit')?.value) || 0;
    if (credit > 0) {
      group.patchValue({ debit: 0 }, { emitEvent: false });
    }
    this.formTick.update((n) => n + 1);
  }

  protected cancel(): void {
    void this.router.navigate(['/app/journal-entries']);
  }

  protected save(): void {
    if (this.needsRelogin()) {
      this.error.set(this.i18n.translate('journalEntryForm.staleSessionRelogin'));
      return;
    }
    if (!this.canSave() || !this.hasPermission()) {
      this.showFieldErrors.set(true);
      this.headerForm.markAllAsTouched();
      this.linesForm.markAllAsTouched();
      if (!this.allLineDimensionsValid()) {
        this.error.set(this.i18n.translate('journalEntryForm.errorDimensionsRequired'));
      }
      return;
    }
    this.showFieldErrors.set(false);
    const payload = this.buildPayload();
    this.saving.set(true);    if (this.isCreate()) {
      this.journalApi
        .create(payload)
        .pipe(
          catchError((err) => {
            this.error.set(this.formatError(err));
            return of(null);
          }),
          finalize(() => this.saving.set(false)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((id) => {
          if (id) {
            void this.router.navigate(['/app/journal-entries', id]);
          }
        });
    } else {
      this.journalApi
        .update(this.publicId()!, payload)
        .pipe(
          catchError((err) => {
            this.error.set(this.formatError(err));
            return of(undefined);
          }),
          finalize(() => this.saving.set(false)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe(() => {
          void this.router.navigate(['/app/journal-entries', this.publicId()]);
        });
    }
  }

  private applyAccountToLine(index: number): void {
    const group = this.linesForm.at(index);
    const accountId = String(group.get('accountPublicId')?.value ?? '').trim();
    const base = this.headerForm.controls.baseCurrencyPublicId.value?.trim() ?? '';
    const resolved = resolveLineDimensions(
      accountId,
      this.accountById().get(accountId),
      base,
      this.dimensionIndexes(),
    );

    const lineCurrency =
      resolved.accountCurrencyPublicId || base || group.get('currencyPublicId')?.value || '';
    const pruned = pruneLineDimensionsForAccount(resolved, {
      partnerPublicId: String(group.get('partnerPublicId')?.value ?? ''),
      safePublicId: String(group.get('safePublicId')?.value ?? ''),
      bankAccountPublicId: String(group.get('bankAccountPublicId')?.value ?? ''),
    });

    group.patchValue(
      {
        currencyPublicId: lineCurrency,
        exchangeRate: resolved.showLineCurrency ? group.get('exchangeRate')?.value || 1 : 1,
        partnerPublicId: pruned.partnerPublicId,
        safePublicId: pruned.safePublicId,
        bankAccountPublicId: pruned.bankAccountPublicId,
      },
      { emitEvent: false },
    );

    if (resolved.showLineCurrency) {
      this.fetchExchangeRateForLine(index);
    }
  }

  private fetchExchangeRateForLine(index: number): void {
    const group = this.linesForm.at(index);
    const currencyId = String(group.get('currencyPublicId')?.value ?? '').trim();
    const base = this.headerForm.controls.baseCurrencyPublicId.value?.trim() ?? '';
    const entryDate = this.headerForm.controls.entryDate.value ?? '';

    if (!currencyId || currencyId === base) {
      group.patchValue({ exchangeRate: 1 }, { emitEvent: false });
      this.formTick.update((n) => n + 1);
      return;
    }

    this.exchangeRatesApi
      .lookup(currencyId)
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((rates) => {
        const resolved = this.exchangeRatesApi.resolveRateForDate(rates, entryDate) ?? 1;
        group.patchValue({ exchangeRate: resolved }, { emitEvent: false });
        this.formTick.update((n) => n + 1);
      });
  }

  private buildPayload(): JournalEntryUpsertPayload {
    const header = this.headerForm.getRawValue();
    const lines: JournalEntryLineInput[] = this.linesForm.controls.map((g) => {
      const v = g.getRawValue();
      return {
        accountPublicId: v.accountPublicId,
        debit: roundMoney(Number(v.debit) || 0),
        credit: roundMoney(Number(v.credit) || 0),
        currencyPublicId: v.currencyPublicId || header.baseCurrencyPublicId || '',
        exchangeRate: Number(v.exchangeRate) || 1,
        partnerPublicId: v.partnerPublicId?.trim() || null,
        safePublicId: v.safePublicId?.trim() || null,
        bankAccountPublicId: v.bankAccountPublicId?.trim() || null,
        costCenterPublicId: v.costCenterPublicId?.trim() || null,
      };
    });
    return {
      branchPublicId: header.branchPublicId?.trim() ?? '',
      entryDate: toApiDateTime(header.entryDate ?? ''),
      lines,
    };
  }

  private patchFromDetail(detail: JournalEntryDetailDto, defaultCurrencyId: string): void {
    this.setHeaderField('documentNo', detail.documentNo);
    const firstLineCurrency = detail.lines[0]?.currencyPublicId || defaultCurrencyId;
    this.headerForm.patchValue({
      entryDate: toInputDateValue(detail.entryDate),
      branchPublicId: detail.branchPublicId,
      baseCurrencyPublicId: firstLineCurrency,
    });
    this.reloadDimensionLookups(detail.branchPublicId);
    this.linesForm.clear();
    for (const line of detail.lines) {
      const g = emptyLineGroup(this.fb, line.currencyPublicId || defaultCurrencyId);
      g.patchValue({
        accountPublicId: line.accountPublicId,
        costCenterPublicId: line.costCenterPublicId ?? '',
        partnerPublicId: line.partnerPublicId ?? '',
        safePublicId: line.safePublicId ?? '',
        bankAccountPublicId: line.bankAccountPublicId ?? '',
        debit: line.debit,
        credit: line.credit,
        currencyPublicId: line.currencyPublicId,
        exchangeRate: line.exchangeRate,
      });
      this.linesForm.push(g);
    }
    if (this.linesForm.length < 2) {
      while (this.linesForm.length < 2) {
        this.addLine();
      }
    }
    this.formTick.update((n) => n + 1);
  }

  private reloadDimensionLookups(branchPublicId: string): void {
    forkJoin({
      partners: this.partnersApi.listForJournal().pipe(catchError(() => of([]))),
      safes: this.safesApi.lookup(branchPublicId).pipe(catchError(() => of([]))),
      banks: this.banksApi.lookup().pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ partners, safes, banks }) => {
        this.dimensionIndexes.set(
          buildJournalLineDimensionIndexes(partners, safes, banks, this.lang()),
        );
        this.formTick.update((n) => n + 1);
      });
  }

  private setHeaderField(name: 'documentNo', value: string): void {
    const ctrl = this.headerForm.get(name);
    if (!ctrl) {
      return;
    }
    const wasDisabled = ctrl.disabled;
    if (wasDisabled) {
      ctrl.enable({ emitEvent: false });
    }
    ctrl.setValue(value, { emitEvent: false });
    if (wasDisabled) {
      ctrl.disable({ emitEvent: false });
    }
  }

  private formatError(err: unknown): string {
    const perm = this.isCreate() ? JOURNAL_ENTRY_PERMISSIONS.create : JOURNAL_ENTRY_PERMISSIONS.edit;
    return formatJournalEntryApiError(err, this.i18n, this.auth, 'journalEntryForm', perm);
  }
}
