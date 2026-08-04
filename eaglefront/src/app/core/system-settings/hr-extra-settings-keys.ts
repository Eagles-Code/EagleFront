export const HR_EXTRA_SETTING_KEYS = {
  workStartTime: 'Core.Hr.Attendance.WorkStartTime',
  workEndTime: 'Core.Hr.Attendance.WorkEndTime',
  maxLateTimesBeforeWarning: 'Core.Hr.Attendance.MaxLateTimesBeforeWarning',
  workingHoursPerDay: 'Core.Hr.Attendance.WorkingHoursPerDay',
  maxAbsenceDaysBeforeTermination: 'Core.Hr.Absence.MaxDaysBeforeTermination',
  absenceNotificationDays: 'Core.Hr.Absence.NotificationDays',
  salaryCalculationType: 'Core.Hr.Payroll.SalaryCalculationType',
  payrollDay: 'Core.Hr.Payroll.PayrollDay',
  taxBracketsJson: 'Core.Hr.Payroll.TaxBracketsJson',
  overtimeMinMinutes: 'Core.Hr.Overtime.MinMinutes',
  overtimeApprovalRequired: 'Core.Hr.Overtime.ApprovalRequired',
  overtimeCalculationBase: 'Core.Hr.Overtime.CalculationBase',
  loanMaxAmount: 'Core.Hr.Loan.MaxAmount',
  loanMinMonthsBeforeNewLoan: 'Core.Hr.Loan.MinMonthsBeforeNewLoan',
  loanRepaymentMonths: 'Core.Hr.Loan.RepaymentMonths',
  leaveEncashmentEnabled: 'Core.Hr.Leave.EncashmentEnabled',
} as const;

export const HR_ATTENDANCE_EXTRA_KEYS = [
  HR_EXTRA_SETTING_KEYS.workStartTime,
  HR_EXTRA_SETTING_KEYS.workEndTime,
  HR_EXTRA_SETTING_KEYS.maxLateTimesBeforeWarning,
  HR_EXTRA_SETTING_KEYS.workingHoursPerDay,
  HR_EXTRA_SETTING_KEYS.maxAbsenceDaysBeforeTermination,
  HR_EXTRA_SETTING_KEYS.absenceNotificationDays,
] as const;

export const HR_PAYROLL_EXTRA_KEYS = [
  HR_EXTRA_SETTING_KEYS.salaryCalculationType,
  HR_EXTRA_SETTING_KEYS.payrollDay,
  HR_EXTRA_SETTING_KEYS.taxBracketsJson,
] as const;

export const HR_OVERTIME_EXTRA_KEYS = [
  HR_EXTRA_SETTING_KEYS.overtimeMinMinutes,
  HR_EXTRA_SETTING_KEYS.overtimeApprovalRequired,
  HR_EXTRA_SETTING_KEYS.overtimeCalculationBase,
] as const;

export const HR_LOAN_EXTRA_KEYS = [
  HR_EXTRA_SETTING_KEYS.loanMaxAmount,
  HR_EXTRA_SETTING_KEYS.loanMinMonthsBeforeNewLoan,
  HR_EXTRA_SETTING_KEYS.loanRepaymentMonths,
] as const;

export const HR_LEAVE_EXTRA_KEYS = [HR_EXTRA_SETTING_KEYS.leaveEncashmentEnabled] as const;
