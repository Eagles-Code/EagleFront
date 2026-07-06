import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { PayrollRunsService, type EmployeePayslipDto } from '../../../core/hr/payroll-runs.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { hrPayrollAppPath } from '../payroll.routes';
import { formatPayrollDate, payrollItemDescriptionKey, resolvePayrollError } from '../payroll.util';

@Component({
  selector: 'app-payroll-payslip',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './payroll-payslip.component.html',
  styleUrls: ['../payroll-shared.scss', './payroll-payslip.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollPayslipComponent {
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly api = inject(PayrollRunsService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly slip = signal<EmployeePayslipDto | null>(null);
  protected readonly earningsLines = computed(() => (this.slip()?.lines ?? []).filter((l) => l.isEarning));
  protected readonly deductionLines = computed(() => (this.slip()?.lines ?? []).filter((l) => !l.isEarning));
  protected readonly payrollItemDescriptionKey = payrollItemDescriptionKey;
  protected readonly formatPayrollDate = formatPayrollDate;
  protected formatPayrollMoney = (amount: number) => this.currencyFormat.format(amount);
  protected readonly hrPayrollAppPath = hrPayrollAppPath;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const runId = params.get('runId') ?? '';
      const employeeId = params.get('employeeId') ?? '';
      if (!runId || !employeeId) {
        this.error.set('Invalid payslip route');
        this.loading.set(false);
        return;
      }
      this.loading.set(true);
      this.api
        .getPayslip(runId, employeeId)
        .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (dto) => this.slip.set(dto),
          error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
        });
    });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected employeeName(dto: EmployeePayslipDto): string {
    return this.lang() === 'ar' ? dto.employee.nameAr : dto.employee.nameEn;
  }

  protected deptName(dto: EmployeePayslipDto): string | null {
    const ar = dto.employee.departmentNameAr;
    const en = dto.employee.departmentNameEn;
    return this.lang() === 'ar' ? ar ?? en : en ?? ar;
  }
}
