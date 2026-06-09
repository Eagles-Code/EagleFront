export interface EmployeeSalaryPackageDto {
  basicSalary: number;
  housingAllowance: number;
  transportationAllowance: number;
  insurableSalary: number | null;
  isSocialInsuranceEnrolled: boolean;
  socialInsuranceOverridePct: number | null;
  isHealthInsuranceEnrolled: boolean;
  healthInsuranceOverrideAmount: number | null;
  healthInsuranceOverridePct: number | null;
  activeContractPublicId: string | null;
  grossSalary: number;
  insurableBase: number;
  socialInsuranceDeduction: number;
  healthInsuranceDeduction: number;
  totalDeductions: number;
  netSalary: number;
  socialInsuranceCompanyContribution: number;
}

export type UpsertEmployeeSalaryPackagePayload = Pick<
  EmployeeSalaryPackageDto,
  | 'basicSalary'
  | 'housingAllowance'
  | 'transportationAllowance'
  | 'insurableSalary'
  | 'isSocialInsuranceEnrolled'
  | 'socialInsuranceOverridePct'
  | 'isHealthInsuranceEnrolled'
  | 'healthInsuranceOverrideAmount'
  | 'healthInsuranceOverridePct'
>;
