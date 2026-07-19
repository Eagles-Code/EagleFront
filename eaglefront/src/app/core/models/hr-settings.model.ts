export type LeaveBalanceRenewalMode = 'jan1' | 'hiredate' | 'fiscal';
export type LeaveColleagueOverlapMode = 'limited' | 'forbidden' | 'manager';
export type AutoCheckoutMode = 'shift_end' | 'shift_plus_1h' | 'midnight';
export type HrPayrollDeductionType = 'minutes' | 'dailypercentage' | 'fixedamount' | 'daymultiplier';
export type HrAbsenceDeductionType = 'dailypercentage' | 'fixedamount' | 'daymultiplier';

export interface SickLeaveTierDto {
  days: number;
  payPercent: number;
}

export interface HrLeavePoliciesDto {
  annualBalanceDays: number;
  maxCarryOverDays: number;
  balanceRenewalMode: LeaveBalanceRenewalMode;
  accrualDuringProbation: boolean;
  minAdvanceNoticeDays: number;
  maxConsecutiveDays: number;
  colleagueOverlapMode: LeaveColleagueOverlapMode;
  deductWeekends: boolean;
  sickLeaveTiers: SickLeaveTierDto[];
  medicalReportRequired: boolean;
  medicalReportAfterDays: number;
}

export interface HrOvertimePoliciesDto {
  rateWeekday: number;
  rateWeekend: number;
  ratePublicHoliday: number;
  maxHoursPerDay: number;
  maxHoursPerMonth: number;
}

export interface HrLoanPoliciesDto {
  minServiceMonths: number;
  maxMultiplier: number;
  allowMultipleActiveLoans: boolean;
}

/** InsurableSalaryBase: BasicOnly=1, BasicAndHousing=2, BasicHousingTransport=3 */
export type InsurableSalaryBase = 1 | 2 | 3;

/** HealthInsuranceMode: Percentage=1, FixedAmount=2 */
export type HealthInsuranceMode = 1 | 2;

export interface HrPayrollPoliciesDto {
  socialInsurancePercentageEmployee: number;
  socialInsurancePercentageCompany: number;
  insurableSalaryBase: InsurableSalaryBase;
  healthInsuranceMode: HealthInsuranceMode;
  healthInsurancePercentageEmployee: number;
  healthInsuranceFixedAmount: number;
}

export interface HrAttendancePoliciesDto {
  graceMinutes: number;
  workingDays: number[];
  autoCheckoutEnabled: boolean;
  autoCheckoutMode: AutoCheckoutMode;
  autoCheckoutNotifyEmployee: boolean;
  lateDeductionType: HrPayrollDeductionType;
  lateDeductionValue: number;
  absenceDeductionType: HrAbsenceDeductionType;
  absenceDeductionValue: number;
}

export enum AttendanceDeductionReason {
  Late15To30 = 1,
  AbsenceWithoutExcuse = 2,
}

export enum AttendanceDeductionOccurrence {
  First = 1,
  Second = 2,
  Third = 3,
}

export enum AttendanceDeductionActionType {
  OralWarning = 1,
  DayWagePercent = 2,
  FullDayDeduction = 3,
}

export interface AttendanceDeductionRuleDto {
  publicId: string;
  code: string;
  reason: AttendanceDeductionReason;
  occurrence: AttendanceDeductionOccurrence;
  actionType: AttendanceDeductionActionType;
  actionValue: number | null;
  isActive: boolean;
  sortOrder: number;
}

export interface AttendanceDeductionRulePayload {
  reason: AttendanceDeductionReason;
  occurrence: AttendanceDeductionOccurrence;
  actionType: AttendanceDeductionActionType;
  actionValue: number | null;
  isActive: boolean;
  sortOrder: number;
}

export enum MissionLocationType {
  Local = 1,
  International = 2,
}

export interface MissionAllowanceTierDto {
  publicId: string;
  code: string;
  jobGradeLabelAr: string;
  jobGradeLabelEn: string;
  locationType: MissionLocationType;
  dailyAllowanceAmount: number;
  accommodationTierAr: string;
  accommodationTierEn: string;
  isActive: boolean;
  sortOrder: number;
}

export interface MissionAllowanceTierPayload {
  jobGradeLabelAr: string;
  jobGradeLabelEn: string;
  locationType: MissionLocationType;
  dailyAllowanceAmount: number;
  accommodationTierAr: string;
  accommodationTierEn: string;
  isActive: boolean;
  sortOrder: number;
}
