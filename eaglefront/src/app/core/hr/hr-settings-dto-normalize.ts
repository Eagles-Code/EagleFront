import type {
  AttendanceDeductionRuleDto,
  HrAttendancePoliciesDto,
  HrLeavePoliciesDto,
  HrLoanPoliciesDto,
  HrOvertimePoliciesDto,
  HrPayrollPoliciesDto,
  MissionAllowanceTierDto,
  SickLeaveTierDto,
} from '../models/hr-settings.model';

function num(o: Record<string, unknown>, ...keys: string[]): number {
  for (const k of keys) {
    const v = o[k];
    if (v !== undefined && v !== null && v !== '') return Number(v);
  }
  return 0;
}

function bool(o: Record<string, unknown>, ...keys: string[]): boolean {
  for (const k of keys) {
    const v = o[k];
    if (v !== undefined && v !== null) return Boolean(v);
  }
  return false;
}

function str(o: Record<string, unknown>, fallback: string, ...keys: string[]): string {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'string' && v) return v;
  }
  return fallback;
}

export function normalizeLeavePolicies(raw: unknown): HrLeavePoliciesDto {
  const o = raw as Record<string, unknown>;
  const tiersRaw = o['sickLeaveTiers'] ?? o['SickLeaveTiers'] ?? [];
  const tiers = Array.isArray(tiersRaw)
    ? tiersRaw.map((t) => {
        const x = t as Record<string, unknown>;
        return { days: num(x, 'days', 'Days'), payPercent: num(x, 'payPercent', 'PayPercent') } satisfies SickLeaveTierDto;
      })
    : [];
  return {
    annualBalanceDays: num(o, 'annualBalanceDays', 'AnnualBalanceDays') || 30,
    maxCarryOverDays: num(o, 'maxCarryOverDays', 'MaxCarryOverDays') || 5,
    balanceRenewalMode: str(o, 'jan1', 'balanceRenewalMode', 'BalanceRenewalMode') as HrLeavePoliciesDto['balanceRenewalMode'],
    accrualDuringProbation: bool(o, 'accrualDuringProbation', 'AccrualDuringProbation'),
    minAdvanceNoticeDays: num(o, 'minAdvanceNoticeDays', 'MinAdvanceNoticeDays') || 3,
    maxConsecutiveDays: num(o, 'maxConsecutiveDays', 'MaxConsecutiveDays') || 14,
    colleagueOverlapMode: str(o, 'limited', 'colleagueOverlapMode', 'ColleagueOverlapMode') as HrLeavePoliciesDto['colleagueOverlapMode'],
    deductWeekends: bool(o, 'deductWeekends', 'DeductWeekends'),
    sickLeaveTiers: tiers.length ? tiers : [
      { days: 30, payPercent: 100 },
      { days: 60, payPercent: 75 },
      { days: 30, payPercent: 0 },
    ],
    medicalReportRequired: bool(o, 'medicalReportRequired', 'MedicalReportRequired') ?? true,
    medicalReportAfterDays: num(o, 'medicalReportAfterDays', 'MedicalReportAfterDays') || 3,
  };
}

export function normalizeOvertimePolicies(raw: unknown): HrOvertimePoliciesDto {
  const o = raw as Record<string, unknown>;
  return {
    rateWeekday: num(o, 'rateWeekday', 'RateWeekday') || 1.5,
    rateWeekend: num(o, 'rateWeekend', 'RateWeekend') || 2,
    ratePublicHoliday: num(o, 'ratePublicHoliday', 'RatePublicHoliday') || 2.5,
    maxHoursPerDay: num(o, 'maxHoursPerDay', 'MaxHoursPerDay') || 4,
    maxHoursPerMonth: num(o, 'maxHoursPerMonth', 'MaxHoursPerMonth') || 60,
  };
}

export function normalizePayrollPolicies(raw: unknown): HrPayrollPoliciesDto {
  const o = raw as Record<string, unknown>;
  const base = num(o, 'insurableSalaryBase', 'InsurableSalaryBase') || 2;
  const mode = num(o, 'healthInsuranceMode', 'HealthInsuranceMode') || 2;
  return {
    socialInsurancePercentageEmployee: num(o, 'socialInsurancePercentageEmployee', 'SocialInsurancePercentageEmployee'),
    socialInsurancePercentageCompany: num(o, 'socialInsurancePercentageCompany', 'SocialInsurancePercentageCompany'),
    insurableSalaryBase: (base === 1 || base === 3 ? base : 2) as HrPayrollPoliciesDto['insurableSalaryBase'],
    healthInsuranceMode: (mode === 1 ? 1 : 2) as HrPayrollPoliciesDto['healthInsuranceMode'],
    healthInsurancePercentageEmployee: num(o, 'healthInsurancePercentageEmployee', 'HealthInsurancePercentageEmployee'),
    healthInsuranceFixedAmount: num(o, 'healthInsuranceFixedAmount', 'HealthInsuranceFixedAmount'),
  };
}

export function normalizeLoanPolicies(raw: unknown): HrLoanPoliciesDto {
  const o = raw as Record<string, unknown>;
  return {
    minServiceMonths: num(o, 'minServiceMonths', 'MinServiceMonths') || 12,
    maxMultiplier: num(o, 'maxMultiplier', 'MaxMultiplier') || 3,
    allowMultipleActiveLoans: bool(o, 'allowMultipleActiveLoans', 'AllowMultipleActiveLoans'),
  };
}

export function normalizeAttendancePolicies(raw: unknown): HrAttendancePoliciesDto {
  const o = raw as Record<string, unknown>;
  const wd = o['workingDays'] ?? o['WorkingDays'];
  const workingDays = Array.isArray(wd)
    ? wd.map((d) => Number(d)).filter((d) => !Number.isNaN(d))
    : [0, 1, 2, 3, 4];
  const absenceValRaw = o['absenceDeductionValue'] ?? o['AbsenceDeductionValue'];
  const lateValRaw = o['lateDeductionValue'] ?? o['LateDeductionValue'];
  return {
    graceMinutes: num(o, 'graceMinutes', 'GraceMinutes') || 15,
    workingDays,
    autoCheckoutEnabled: bool(o, 'autoCheckoutEnabled', 'AutoCheckoutEnabled') ?? true,
    autoCheckoutMode: str(o, 'shift_end', 'autoCheckoutMode', 'AutoCheckoutMode') as HrAttendancePoliciesDto['autoCheckoutMode'],
    autoCheckoutNotifyEmployee: bool(o, 'autoCheckoutNotifyEmployee', 'AutoCheckoutNotifyEmployee'),
    lateDeductionType: normalizeDeductionType(str(o, 'minutes', 'lateDeductionType', 'LateDeductionType')),
    lateDeductionValue:
      lateValRaw !== undefined && lateValRaw !== null && lateValRaw !== '' ? Number(lateValRaw) : 0,
    absenceDeductionType: normalizeAbsenceDeductionType(
      str(o, 'daymultiplier', 'absenceDeductionType', 'AbsenceDeductionType'),
    ),
    absenceDeductionValue:
      absenceValRaw !== undefined && absenceValRaw !== null && absenceValRaw !== ''
        ? Number(absenceValRaw)
        : 2,
  };
}

function normalizeDeductionType(value: string): HrAttendancePoliciesDto['lateDeductionType'] {
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, '');
  if (normalized === 'dailypercentage' || normalized === 'percentage') return 'dailypercentage';
  if (normalized === 'fixedamount' || normalized === 'fixed') return 'fixedamount';
  if (normalized === 'daymultiplier' || normalized === 'multiplier') return 'daymultiplier';
  return 'minutes';
}

function normalizeAbsenceDeductionType(value: string): HrAttendancePoliciesDto['absenceDeductionType'] {
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, '');
  if (normalized === 'dailypercentage' || normalized === 'percentage') return 'dailypercentage';
  if (normalized === 'fixedamount' || normalized === 'fixed') return 'fixedamount';
  return 'daymultiplier';
}

export function normalizeDeductionRule(raw: unknown): AttendanceDeductionRuleDto {
  const o = raw as Record<string, unknown>;
  const av = o['actionValue'] ?? o['ActionValue'];
  return {
    publicId: String(o['publicId'] ?? o['PublicId'] ?? ''),
    code: String(o['code'] ?? o['Code'] ?? ''),
    reason: num(o, 'reason', 'Reason') as AttendanceDeductionRuleDto['reason'],
    occurrence: num(o, 'occurrence', 'Occurrence') as AttendanceDeductionRuleDto['occurrence'],
    actionType: num(o, 'actionType', 'ActionType') as AttendanceDeductionRuleDto['actionType'],
    actionValue: av === null || av === undefined ? null : Number(av),
    isActive: bool(o, 'isActive', 'IsActive') ?? true,
    sortOrder: num(o, 'sortOrder', 'SortOrder'),
  };
}

export function normalizeDeductionRuleList(raw: unknown): AttendanceDeductionRuleDto[] {
  const list = Array.isArray(raw) ? raw : [];
  return list.map(normalizeDeductionRule);
}

export function normalizeMissionTier(raw: unknown): MissionAllowanceTierDto {
  const o = raw as Record<string, unknown>;
  return {
    publicId: String(o['publicId'] ?? o['PublicId'] ?? ''),
    code: String(o['code'] ?? o['Code'] ?? ''),
    jobGradeLabelAr: String(o['jobGradeLabelAr'] ?? o['JobGradeLabelAr'] ?? ''),
    jobGradeLabelEn: String(o['jobGradeLabelEn'] ?? o['JobGradeLabelEn'] ?? ''),
    locationType: num(o, 'locationType', 'LocationType') as MissionAllowanceTierDto['locationType'],
    dailyAllowanceAmount: num(o, 'dailyAllowanceAmount', 'DailyAllowanceAmount'),
    accommodationTierAr: String(o['accommodationTierAr'] ?? o['AccommodationTierAr'] ?? ''),
    accommodationTierEn: String(o['accommodationTierEn'] ?? o['AccommodationTierEn'] ?? ''),
    isActive: bool(o, 'isActive', 'IsActive') ?? true,
    sortOrder: num(o, 'sortOrder', 'SortOrder'),
  };
}

export function normalizeMissionTierList(raw: unknown): MissionAllowanceTierDto[] {
  const list = Array.isArray(raw) ? raw : [];
  return list.map(normalizeMissionTier);
}
