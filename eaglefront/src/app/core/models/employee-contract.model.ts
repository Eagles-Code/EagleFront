/** ContractType: Permanent=1, FixedTerm=2, Temporary=3, PartTime=4, Internship=5 */
export type ContractType = 1 | 2 | 3 | 4 | 5;

export const CONTRACT_PERMANENT: ContractType = 1;
export const CONTRACT_FIXED_TERM: ContractType = 2;
export const CONTRACT_TEMPORARY: ContractType = 3;
export const CONTRACT_PART_TIME: ContractType = 4;
export const CONTRACT_INTERNSHIP: ContractType = 5;

export interface EmployeeContractListItemDto {
  publicId: string;
  employeePublicId: string;
  employeeCode: string;
  contractNumber: string;
  contractType: ContractType;
  startDate: string;
  endDate: string | null;
  salaryStructurePublicId: string | null;
  salaryStructureName: string | null;
  /** TODO(api): Legacy field kept until EmployeeContract.SalaryStructure fully replaces basic salary backend requirements. */
  basicSalary: number;
  housingAllowance: number | null;
  transportationAllowance: number | null;
  isActive: boolean;
}

export type EmployeeContractDetailDto = EmployeeContractListItemDto & {
  housingAllowance: number | null;
  transportationAllowance: number | null;
};

export interface EmployeeContractsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  employeePublicId?: string | null;
  includeInactive?: boolean;
}

export interface EmployeeContractCreatePayload {
  employeePublicId: string;
  contractType: ContractType;
  startDate: string;
  endDate: string | null;
  salaryStructurePublicId: string | null;
  /** TODO(api): Legacy field kept until backend accepts SalaryStructure without fixed salary components. */
  basicSalary: number;
  housingAllowance: number | null;
  transportationAllowance: number | null;
}

export interface EmployeeContractUpdatePayload extends EmployeeContractCreatePayload {
  isActive: boolean;
}
