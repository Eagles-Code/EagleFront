import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { PayrollRunsService } from '../../../core/hr/payroll-runs.service';
import { BankAccountsLookupService } from '../../../core/treasury/bank-accounts-lookup.service';
import { SafesLookupService } from '../../../core/treasury/safes-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BankAccountLedgerLookupDto, SafeLedgerLookupDto } from '../../../core/models/ledger-dimension.model';
import type { PaymentMethodType } from '../../../core/models/payroll-run.model';
import { resolvePayrollError, todayInputDateValue } from '../payroll.util';

@Component({
  selector: 'app-payroll-pay-modal',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent, AppDateInputComponent],
  templateUrl: './payroll-pay-modal.component.html',
  styleUrls: ['../payroll-shared.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollPayModalComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  readonly runPublicId = input.required<string>();
  readonly branchPublicId = input.required<string>();
  readonly closed = output<void>();
  readonly paid = output<void>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly payrollApi = inject(PayrollRunsService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  protected readonly i18n = inject(I18nService);

  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    paymentDate: [todayInputDateValue(), Validators.required],
    paymentMethod: [1 as PaymentMethodType, Validators.required],
    safePublicId: [''],
    bankAccountPublicId: [''],
  });

  constructor() {
    effect(() => {
      const branchId = this.branchPublicId();
      if (!branchId) {
        return;
      }
      forkJoin({
        safes: this.safesApi.lookup(branchId).pipe(catchError(() => of([] as SafeLedgerLookupDto[]))),
        banks: this.banksApi.lookup().pipe(catchError(() => of([] as BankAccountLedgerLookupDto[]))),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(({ safes, banks }) => {
          this.safes.set(safes);
          this.banks.set(banks);
        });
    });

    this.form.controls.paymentMethod.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((method) => {
      if (method === 1) {
        this.form.controls.bankAccountPublicId.setValue('');
      } else if (method === 2) {
        this.form.controls.safePublicId.setValue('');
      }
    });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected instrumentLabel(row: { nameAr: string; nameEn: string; code: string }): string {
    const name = this.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected useSafe(): boolean {
    const m = this.form.controls.paymentMethod.value;
    return m === 1;
  }

  protected close(): void {
    this.closed.emit();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const safeId = raw.safePublicId.trim() || null;
    const bankId = raw.bankAccountPublicId.trim() || null;
    if (this.useSafe() && !safeId) {
      this.error.set(this.i18n.translate('payrollDetails.paySelectSafe'));
      return;
    }
    if (!this.useSafe() && !bankId) {
      this.error.set(this.i18n.translate('payrollDetails.paySelectBank'));
      return;
    }
    this.saving.set(true);
    this.payrollApi
      .pay(this.runPublicId(), {
        paymentDate: `${raw.paymentDate}T12:00:00`,
        paymentMethod: Number(raw.paymentMethod) as PaymentMethodType,
        safePublicId: this.useSafe() ? safeId : null,
        bankAccountPublicId: this.useSafe() ? null : bankId,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.paid.emit(),
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }
}
