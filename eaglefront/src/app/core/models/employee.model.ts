/** GenderType: Male=1, Female=2 */
export type GenderType = 1 | 2;

/** MaritalStatusType: Single=1, Married=2, Divorced=3, Widowed=4 */
export type MaritalStatusType = 1 | 2 | 3 | 4;

/** EmploymentStatusType: Active=1, OnProbation=2, OnLeave=3, Suspended=4, Terminated=5, Resigned=6 */
export type EmploymentStatusType = 1 | 2 | 3 | 4 | 5 | 6;

export const GENDER_MALE: GenderType = 1;
export const GENDER_FEMALE: GenderType = 2;

export const MARITAL_SINGLE: MaritalStatusType = 1;
export const MARITAL_MARRIED: MaritalStatusType = 2;
export const MARITAL_DIVORCED: MaritalStatusType = 3;
export const MARITAL_WIDOWED: MaritalStatusType = 4;

export const EMPLOYMENT_ACTIVE: EmploymentStatusType = 1;
export const EMPLOYMENT_ON_PROBATION: EmploymentStatusType = 2;
export const EMPLOYMENT_ON_LEAVE: EmploymentStatusType = 3;
export const EMPLOYMENT_SUSPENDED: EmploymentStatusType = 4;
export const EMPLOYMENT_TERMINATED: EmploymentStatusType = 5;
export const EMPLOYMENT_RESIGNED: EmploymentStatusType = 6;

/** `GET /api/hr/employees` row */
export interface EmployeeListItemDto {
  publicId: string;
  employeeCode: string;
  branchPublicId: string;
  departmentPublicId: string | null;
  jobTitlePublicId: string | null;
  firstNameAr: string;
  firstNameEn: string;
  lastNameAr: string;
  lastNameEn: string;
  employmentStatus: EmploymentStatusType;
  hireDate: string;
  isDeleted: boolean;
}

/** `GET /api/hr/employees/{publicId}` */
export interface EmployeeDetailDto {
  publicId: string;
  employeeCode: string;
  userPublicId: string | null;
  branchPublicId: string;
  departmentPublicId: string | null;
  jobTitlePublicId: string | null;
  firstNameAr: string;
  firstNameEn: string;
  lastNameAr: string;
  lastNameEn: string;
  nationalId: string | null;
  gender: GenderType;
  maritalStatus: MaritalStatusType;
  birthDate: string | null;
  hireDate: string;
  terminationDate: string | null;
  employmentStatus: EmploymentStatusType;
  basicSalary: number;
  insurableSalary: number | null;
  isSocialInsuranceEnrolled: boolean;
  socialInsuranceOverridePct: number | null;
  isHealthInsuranceEnrolled: boolean;
  healthInsuranceOverrideAmount: number | null;
  healthInsuranceOverridePct: number | null;
  isDeleted: boolean;
}

/** `GET /api/hr/employees/lookup` */
export interface EmployeeLookupItemDto {
  publicId: string;
  employeeCode: string;
  displayNameAr: string;
  displayNameEn: string;
}

export interface EmployeesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  branchPublicId?: string | null;
  includeDeleted?: boolean;
}

export interface EmployeeCreatePayload {
  branchPublicId: string;
  userPublicId: string | null;
  departmentPublicId: string | null;
  jobTitlePublicId: string | null;
  firstNameAr: string;
  firstNameEn: string;
  lastNameAr: string;
  lastNameEn: string;
  nationalId: string | null;
  gender: GenderType;
  maritalStatus: MaritalStatusType;
  birthDate: string | null;
  hireDate: string;
  terminationDate: string | null;
  employmentStatus: EmploymentStatusType;
  basicSalary: number;
  insurableSalary?: number | null;
  isSocialInsuranceEnrolled?: boolean;
  socialInsuranceOverridePct?: number | null;
  isHealthInsuranceEnrolled?: boolean;
  healthInsuranceOverrideAmount?: number | null;
  healthInsuranceOverridePct?: number | null;
}

export type EmployeeUpdatePayload = EmployeeCreatePayload;

/** `GET/PUT /api/hr/employees/{id}/contact-info` */
export interface EmployeeContactInfoDto {
  publicId: string | null;
  employeePublicId: string;
  personalMobile: string | null;
  personalEmail: string | null;
  emergencyContactName: string | null;
  emergencyRelationship: string | null;
  emergencyPhone: string | null;
  city: string | null;
  district: string | null;
  addressDetails: string | null;
  hasData: boolean;
}

export interface EmployeeContactInfoUpsertPayload {
  personalMobile: string | null;
  personalEmail: string | null;
  emergencyContactName: string | null;
  emergencyRelationship: string | null;
  emergencyPhone: string | null;
  city: string | null;
  district: string | null;
  addressDetails: string | null;
}
