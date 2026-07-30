import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { JOURNAL_ENTRY_PERMISSIONS } from '../../../core/accounting/journal-entry-permissions';
import type { ExpenseDetailDto } from '../../../core/models/expense.model';
import { ExpensesService } from '../../../core/treasury/expenses.service';
import { formatMoney } from '../../partners/partner.util';
import {
  displayExpenseStatusBadgeClass,
  displayExpenseStatusLabelKey,
  formatExpenseDate,
  resolveExpenseError,
} from '../expense.util';
import { paymentMethodLabelKey } from '../transaction.util';
import type { PaymentMethodValue } from '../../../core/treasury/payment-method.util';

@Component({
  selector: 'app-expense-details-modal',
  imports: [TranslatePipe],
  templateUrl: './expense-details-modal.component.html',
  styleUrl: './expense-details-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseDetailsModalComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  readonly publicId = input.required<string>();
  readonly closed = output<void>();

  protected readonly displayExpenseStatusBadgeClass = displayExpenseStatusBadgeClass;
  protected readonly displayExpenseStatusLabelKey = displayExpenseStatusLabelKey;

  protected readonly i18n = inject(I18nService);
  private readonly api = inject(ExpensesService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly lang = this.i18n.lang;
  protected readonly loading = signal(true);
  protected readonly detail = signal<ExpenseDetailDto | null>(null);

  protected readonly canViewJournal = computed(() =>
    this.auth.hasPermission(JOURNAL_ENTRY_PERMISSIONS.view),
  );

  private loadedPublicId: string | null = null;

  constructor() {
    effect(() => {
      const pid = this.publicId();
      if (!pid || pid === this.loadedPublicId) {
        return;
      }
      this.loadedPublicId = pid;
      this.loading.set(true);
      this.api
        .getByPublicId(pid)
        .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (d) => this.detail.set(d),
          error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
        });
    });
  }

  protected branchLabel(d: ExpenseDetailDto): string {
    return this.lang() === 'en' ? d.branchNameEn || d.branchNameAr : d.branchNameAr || d.branchNameEn;
  }

  protected categoryLabel(d: ExpenseDetailDto): string {
    return this.lang() === 'en'
      ? d.expenseCategoryNameEn || d.expenseCategoryNameAr
      : d.expenseCategoryNameAr || d.expenseCategoryNameEn;
  }

  protected costCenterLabel(d: ExpenseDetailDto): string {
    if (!d.costCenterPublicId?.trim()) {
      return '—';
    }
    const ar = d.costCenterNameAr?.trim();
    const en = d.costCenterNameEn?.trim();
    const name = this.lang() === 'en' ? en || ar : ar || en;
    const code = d.costCenterCode?.trim();
    if (name && code) {
      return `${code} — ${name}`;
    }
    return name || code || '—';
  }

  protected amountDisplay(d: ExpenseDetailDto): string {
    return `${formatMoney(d.amount, this.lang())} ${d.currencyCode}`.trim();
  }

  protected paymentMethodDisplay(d: ExpenseDetailDto): string {
    if (d.paymentMethod == null) {
      return '—';
    }
    return this.i18n.translate(paymentMethodLabelKey(d.paymentMethod as unknown as PaymentMethodValue));
  }

  protected formatDate(value: string | null | undefined): string {
    return formatExpenseDate(value, this.lang());
  }

  protected dismiss(): void {
    this.closed.emit();
  }

  protected openJournalEntry(): void {
    const pid = this.detail()?.journalEntryPublicId;
    if (!pid || !this.canViewJournal()) {
      return;
    }
    this.closed.emit();
    void this.router.navigate(['/app/journal-entries', pid]);
  }
}
