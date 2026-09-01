import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { NoteInstrumentDirection, type ChequeListItemDto } from '../../../core/models/cheque.model';
import { BankAccountsLookupService } from '../../../core/treasury/bank-accounts-lookup.service';
import {
  CHEQUE_PERMISSIONS,
  authHasChequePermission,
} from '../../../core/treasury/cheques-permissions';
import { ChequesService } from '../../../core/treasury/cheques.service';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import type { BankAccountLedgerLookupDto } from '../../../core/models/ledger-dimension.model';
import { formatMoney } from '../../partners/partner.util';
import {
  canDepositCheque,
  chequeStatusLabelKey,
  chequeStatusPillClass,
  formatChequeDate,
  resolveChequeError,
} from '../cheque.util';

@Component({
  selector: 'app-cheque-receivable-management',
  imports: [
    TranslatePipe, FormsModule, ReactiveFormsModule,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './cheque-receivable-management.component.html',
  styleUrl: './cheque-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChequeReceivableManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly chequeStatusLabelKey = chequeStatusLabelKey;
  protected readonly chequeStatusPillClass = chequeStatusPillClass;
  protected readonly formatChequeDate = formatChequeDate;
  protected readonly canDepositCheque = canDepositCheque;

  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ChequesService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly loading = signal(false);
  protected readonly rows = signal<ChequeListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly modalOpen = signal(false);
  protected readonly modalBusy = signal(false);
  protected readonly selected = signal<ChequeListItemDto | null>(null);

  protected readonly depositForm = this.fb.nonNullable.group({
    bankAccountPublicId: ['', Validators.required],
    settlementDate: [new Date().toISOString().slice(0, 10), Validators.required],
  });

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: this.rows() };
    }
    return {
      from: idx * this.pageSize + 1,
      to: Math.min(total, (idx + 1) * this.pageSize),
      idx,
      slice: this.rows(),
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('chequeManagement.receivableNoPermission'), 'cheque-receivable-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              direction: NoteInstrumentDirection.Receivable,
              fromUtc,
              toUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.error.set(resolveChequeError(err, this.i18n));
        },
      });

    afterNextRender(() => {
      this.banksApi.lookup().subscribe({
        next: (list) => this.banks.set(list),
        error: () => this.banks.set([]),
      });
      if (this.hasViewPermission()) {
        this.listRequest.next();
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasChequePermission(this.auth, CHEQUE_PERMISSIONS.view);
  }

  protected hasDepositPermission(): boolean {
    return authHasChequePermission(this.auth, CHEQUE_PERMISSIONS.deposit);
  }

  protected money(v: number): string {
    return formatMoney(v, this.i18n.lang());
  }

  protected statCountDisplay(): string {
    if (this.loading()) {
      return '—';
    }
    return String(this.totalCount()).padStart(2, '0');
  }

  protected partnerLabel(row: ChequeListItemDto): string {
    const name =
      this.i18n.lang() === 'en'
        ? row.partnerNameEn || row.partnerNameAr
        : row.partnerNameAr || row.partnerNameEn;
    return name?.trim() || '—';
  }

  protected refresh(): void {
    this.pageIndex.set(0);
    this.listRequest.next();
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageIndex.set(0);
    this.listRequest.next();
  }

  protected openDeposit(row: ChequeListItemDto): void {
    if (!this.hasDepositPermission() || !canDepositCheque(row.direction, row.status)) {
      return;
    }
    this.selected.set(row);
    this.depositForm.reset({
      bankAccountPublicId: row.bankAccountPublicId,
      settlementDate: new Date().toISOString().slice(0, 10),
    });
    this.modalOpen.set(true);
  }

  protected closeModal(): void {
    if (!this.modalBusy()) {
      this.modalOpen.set(false);
      this.selected.set(null);
    }
  }

  protected confirmDeposit(): void {
    const row = this.selected();
    if (!row || this.depositForm.invalid) {
      this.depositForm.markAllAsTouched();
      return;
    }
    const raw = this.depositForm.getRawValue();
    this.modalBusy.set(true);
    this.api
      .deposit(row.publicId, {
        bankAccountPublicId: raw.bankAccountPublicId,
        settlementDate: raw.settlementDate,
      })
      .pipe(finalize(() => this.modalBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.closeModal();
          this.listRequest.next();
        },
        error: (err: unknown) => this.error.set(resolveChequeError(err, this.i18n)),
      });
  }

  protected bankLabel(b: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
    return `${b.code} — ${name}`;
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.listRequest.next();
  }
}
