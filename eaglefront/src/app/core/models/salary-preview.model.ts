export interface EmployeeSalaryPreviewDto {
  basicSalary: number;
  housingAllowance: number;
  transportationAllowance: number;
  grossSalary: number;
  insurableSalary: number | null;
  insurableBase: number;
  socialInsuranceDeduction: number;
  healthInsuranceDeduction: number;
  totalDeductions: number;
  netSalary: number;
  socialInsuranceCompanyContribution: number;
}
