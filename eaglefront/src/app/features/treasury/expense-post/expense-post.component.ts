import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../core/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, map, of, switchMap } from 'rxjs';
import { AccountingSettingsService } from '../../../core/accounting/accounting-settings.service';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountingSettingDetailDto } from '../../../core/models/accounting-setting.model';
import { ExpensePaymentMethod, type ExpenseDetailDto } from '../../../core/models/expense.model';
import { OrganizationService } from '../../../core/organizations/organization.service';
import {
  EXPENSE_PERMISSIONS,
  authHasExpensePermission,
} from '../../../core/treasury/expenses-permissions';
import { ExpensesService } from '../../../core/treasury/expenses.service';
import {
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  usesWalletPayment,
  requiresMandatoryPaymentReference,
} from '../../../core/treasury/payment-method.util';
import { PaymentMethodFieldsComponent } from '../shared/payment-method-fields/payment-method-fields.component';
import { canPostExpense, formatExpenseDate, resolveExpenseError } from '../expense.util';
import { formatMoney } from '../../partners/partner.util';

@Component({
  selector: 'app-expense-post',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe, PaymentMethodFieldsComponent,
    AppDateInputComponent,
  ],
  templateUrl: './expense-post.component.html',
  styleUrl: './expense-post.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpensePostComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ExpensesService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);

  protected readonly loading = signal(true);
  protected readonly posting = signal(false);
  protected readonly detail = signal<ExpenseDetailDto | null>(null);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);
  protected readonly showFieldErrors = signal(false);

  protected readonly paymentForm = this.fb.nonNullable.group({
    paymentDate: [new Date().toISOString().slice(0, 10)],
    paymentMethod: [ExpensePaymentMethod.Cash],
    safePublicId: [''],
    bankAccountPublicId: [''],
    electronicWalletPublicId: [''],
    paymentReferenceNo: [''],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasApprovePermission(): boolean {
    return authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.approve);
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostExpense(d.status) && this.hasApprovePermission() && !this.posting();
  }

  protected branchName(d: ExpenseDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn || d.branchNameAr : d.branchNameAr || d.branchNameEn;
  }

  protected categoryName(d: ExpenseDetailDto): string {
    return this.i18n.lang() === 'en'
      ? d.expenseCategoryNameEn || d.expenseCategoryNameAr
      : d.expenseCategoryNameAr || d.expenseCategoryNameEn;
  }

  protected formatDate = formatExpenseDate;
  protected money = (v: number, code?: string) => {
    const m = formatMoney(v, this.i18n.lang());
    return code ? `${m} ${code}` : m;
  };

  protected post(): void {
    if (!this.canPost()) {
      return;
    }
    const d = this.detail();
    const pid = d?.publicId;
    if (!pid) {
      return;
    }
    this.showFieldErrors.set(true);
    const raw = this.paymentForm.getRawValue();
    const method = raw.paymentMethod;
    const safeId = raw.safePublicId.trim() || null;
    const bankId = raw.bankAccountPublicId.trim() || null;
    const walletId = raw.electronicWalletPublicId.trim() || null;
    const ref = raw.paymentReferenceNo.trim() || null;

    if (usesSafePayment(method) && !safeId) {
      return;
    }
    if ((usesBankPayment(method) || usesChequePayment(method)) && !bankId) {
      return;
    }
    if (usesWalletPayment(method) && !walletId) {
      return;
    }
    if (requiresMandatoryPaymentReference(method) && !ref) {
      return;
    }

    this.posting.set(true);
    this.api
      .post(pid, {
        paymentDate: raw.paymentDate,
        paymentMethod: method,
        safePublicId: usesSafePayment(method) ? safeId : null,
        bankAccountPublicId: usesBankPayment(method) || usesChequePayment(method) ? bankId : null,
        electronicWalletPublicId: usesWalletPayment(method) ? walletId : null,
        paymentReferenceNo: ref,
      })
      .pipe(finalize(() => this.posting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl('/app/treasury/expenses'),
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
  }

  private load(): void {
    const pid = this.route.snapshot.paramMap.get('publicId');
    if (!pid) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.api
      .getByPublicId(pid)
      .pipe(
        switchMap((detail) =>
          this.orgApi.getLookup().pipe(
            map((orgs) => orgs[0]?.publicId ?? ''),
            switchMap((orgId) =>
              orgId
                ? this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)))
                : of(null),
            ),
            map((settings) => ({ detail, settings })),
          ),
        ),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ detail, settings }) => {
          this.detail.set(detail);
          this.accountingSettings.set(settings);
        },
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
  }
}
