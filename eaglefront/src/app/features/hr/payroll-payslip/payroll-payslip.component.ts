import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { PayrollDomainService } from '../../../core/hr/payroll-domain.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { EmployeePayslipRedesignedDto, PayrollRuleItemDto } from '../../../core/models/payroll-domain.model';
import { hrPayrollAppPath } from '../payroll.routes';
import { formatPayrollDate, resolvePayrollError } from '../payroll.util';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';

@Component({
  selector: 'app-payroll-payslip',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './payroll-payslip.component.html',
  styleUrls: ['../payroll-shared.scss', './payroll-payslip.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollPayslipComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly api = inject(PayrollDomainService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly slip = signal<EmployeePayslipRedesignedDto | null>(null);
  protected readonly payslipGroups = computed(() => {
    const slip = this.slip();
    if (!slip) return [];
    const visible = (line: EmployeePayslipRedesignedDto['lines'][number]) =>
      line.appearsOnPayslip && (line.amount !== 0 || (line.quantityDays ?? 0) > 0);
    if (slip.groups.length > 0) {
      return slip.groups
        .map((group) => ({
          ...group,
          lines: group.lines.filter(visible),
        }))
        .filter((group) => group.lines.length > 0);
    }
    const groups = new Map<string, EmployeePayslipRedesignedDto['groups'][number]>();
    for (const line of slip.lines.filter(visible)) {
      const key = line.categoryCode || line.categoryName || 'UNCATEGORIZED';
      const existing = groups.get(key);
      if (existing) {
        existing.amount += line.amount;
        existing.lines.push(line);
      } else {
        groups.set(key, {
          categoryCode: key,
          categoryName: line.categoryName || key,
          amount: line.amount,
          lines: [line],
        });
      }
    }
    return Array.from(groups.values());
  });
  protected readonly allEmployeeLines = computed(() => this.slip()?.lines ?? []);
  protected readonly formatPayrollDate = formatPayrollDate;
  protected formatPayrollMoney = (amount: number) => this.currencyFormat.format(amount);
  protected readonly hrPayrollAppPath = hrPayrollAppPath;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const runId = params.get('runId') ?? '';
      const employeeId = params.get('employeeId') ?? '';
      if (!runId || !employeeId) {
        this.error.set(this.i18n.translate('payrollSetup.payslip.invalidRoute'));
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

  protected employeeName(dto: EmployeePayslipRedesignedDto): string {
    const ar = dto.employee.nameAr?.trim();
    const en = dto.employee.nameEn?.trim();
    if (this.lang() === 'ar') {
      return ar || en || dto.employee.employeeCode;
    }
    return en || ar || dto.employee.employeeCode;
  }

  protected deptName(dto: EmployeePayslipRedesignedDto): string | null {
    const ar = dto.employee.departmentNameAr;
    const en = dto.employee.departmentNameEn;
    return this.lang() === 'ar' ? ar ?? en : en ?? ar;
  }

  protected ruleLabel(row: PayrollRuleItemDto): string {
    const code = row.ruleCode?.trim();
    if (!code) {
      return row.ruleName?.trim() || '—';
    }
    const key = `payrollSetup.runDetails.ruleCodes.${code}`;
    const translated = this.i18n.translate(key);
    if (translated !== key) {
      return translated;
    }
    return row.ruleName?.trim() || code;
  }

  protected categoryLabel(row: PayrollRuleItemDto): string {
    const code = row.categoryCode?.trim();
    if (code) {
      const key = `payrollSetup.runDetails.categoryCodes.${code}`;
      const translated = this.i18n.translate(key);
      if (translated !== key) {
        return translated;
      }
    }
    return row.categoryName?.trim() || row.categoryCode?.trim() || '—';
  }

  protected formatPayrollDays(days: number | null | undefined): string {
    return days != null && days > 0 ? String(days) : this.i18n.translate('payrollSetup.common.emptyValue');
  }
}
