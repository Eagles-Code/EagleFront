import type { PagedResult } from '../models/api-response.model';
import type {
  EmployeeContactInfoDto,
  EmployeeDetailDto,
  EmployeeListItemDto,
  EmployeeLookupItemDto,
  EmploymentStatusType,
  GenderType,
  MaritalStatusType,
} from '../models/employee.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s || null;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return defaultValue;
  }
  if (typeof v === 'boolean') {
    return v;
  }
  if (typeof v === 'string') {
    return v.toLowerCase() === 'true';
  }
  return Boolean(v);
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function enumNum<T extends number>(o: Record<string, unknown>, camel: string, pascal: string, fallback: T): T {
  return num(o, camel, pascal, fallback) as T;
}

function dateStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v).slice(0, 10);
}

export function normalizeEmployeeListItem(raw: unknown): EmployeeListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    employeeCode: str(o, 'employeeCode', 'EmployeeCode'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) || str(o, 'branchPublicId', 'BranchPublicId'),
    departmentPublicId: strNull(o, 'departmentPublicId', 'DepartmentPublicId'),
    jobTitlePublicId: strNull(o, 'jobTitlePublicId', 'JobTitlePublicId'),
    firstNameAr: str(o, 'firstNameAr', 'FirstNameAr'),
    firstNameEn: str(o, 'firstNameEn', 'FirstNameEn'),
    lastNameAr: str(o, 'lastNameAr', 'LastNameAr'),
    lastNameEn: str(o, 'lastNameEn', 'LastNameEn'),
    employmentStatus: enumNum(o, 'employmentStatus', 'EmploymentStatus', 1 as EmploymentStatusType),
    hireDate: dateStr(o, 'hireDate', 'HireDate') ?? '',
    isDeleted: bool(o, 'isDeleted', 'IsDeleted'),
  };
}

export function normalizeEmployeeDetail(raw: unknown): EmployeeDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = normalizeEmployeeListItem(raw);
  return {
    ...list,
    userPublicId: strNull(o, 'userPublicId', 'UserPublicId'),
    nationalId: strNull(o, 'nationalId', 'NationalId'),
    gender: enumNum(o, 'gender', 'Gender', 1 as GenderType),
    maritalStatus: enumNum(o, 'maritalStatus', 'MaritalStatus', 1 as MaritalStatusType),
    birthDate: dateStr(o, 'birthDate', 'BirthDate'),
    terminationDate: dateStr(o, 'terminationDate', 'TerminationDate'),
    basicSalary: num(o, 'basicSalary', 'BasicSalary', 0),
    insurableSalary: numNull(o, 'insurableSalary', 'InsurableSalary'),
    isSocialInsuranceEnrolled: bool(o, 'isSocialInsuranceEnrolled', 'IsSocialInsuranceEnrolled', true),
    socialInsuranceOverridePct: numNull(o, 'socialInsuranceOverridePct', 'SocialInsuranceOverridePct'),
    isHealthInsuranceEnrolled: bool(o, 'isHealthInsuranceEnrolled', 'IsHealthInsuranceEnrolled', true),
    healthInsuranceOverrideAmount: numNull(o, 'healthInsuranceOverrideAmount', 'HealthInsuranceOverrideAmount'),
    healthInsuranceOverridePct: numNull(o, 'healthInsuranceOverridePct', 'HealthInsuranceOverridePct'),
  };
}

export function normalizeEmployeeLookupItem(raw: unknown): EmployeeLookupItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const firstNameAr = str(o, 'firstNameAr', 'FirstNameAr');
  const lastNameAr = str(o, 'lastNameAr', 'LastNameAr');
  const firstNameEn = str(o, 'firstNameEn', 'FirstNameEn');
  const lastNameEn = str(o, 'lastNameEn', 'LastNameEn');
  const displayNameAr =
    str(o, 'displayNameAr', 'DisplayNameAr') ||
    str(o, 'nameAr', 'NameAr') ||
    str(o, 'fullNameAr', 'FullNameAr') ||
    `${firstNameAr} ${lastNameAr}`.trim();
  const displayNameEn =
    str(o, 'displayNameEn', 'DisplayNameEn') ||
    str(o, 'nameEn', 'NameEn') ||
    str(o, 'fullNameEn', 'FullNameEn') ||
    `${firstNameEn} ${lastNameEn}`.trim();
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    employeeCode: str(o, 'employeeCode', 'EmployeeCode'),
    displayNameAr,
    displayNameEn,
  };
}

export function normalizeEmployeeLookupList(raw: unknown): EmployeeLookupItemDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeEmployeeLookupItem(row));
}

export function normalizePagedEmployeeResult(raw: unknown): PagedResult<EmployeeListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeEmployeeListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems)
    ? rawItems.map((row) => normalizeEmployeeListItem(row))
    : [];

  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function extractCreatedEmployeePublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
    if (pid) {
      return normalizeGuidString(pid) || pid;
    }
  }
  return '';
}

export function normalizeEmployeeContactInfo(raw: unknown): EmployeeContactInfoDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const employeePublicId =
    normalizeGuidString(str(o, 'employeePublicId', 'EmployeePublicId')) ||
    str(o, 'employeePublicId', 'EmployeePublicId');
  const publicIdRaw = strNull(o, 'publicId', 'PublicId');
  return {
    publicId: publicIdRaw ? normalizeGuidString(publicIdRaw) || publicIdRaw : null,
    employeePublicId,
    personalMobile: strNull(o, 'personalMobile', 'PersonalMobile'),
    personalEmail: strNull(o, 'personalEmail', 'PersonalEmail'),
    emergencyContactName: strNull(o, 'emergencyContactName', 'EmergencyContactName'),
    emergencyRelationship: strNull(o, 'emergencyRelationship', 'EmergencyRelationship'),
    emergencyPhone: strNull(o, 'emergencyPhone', 'EmergencyPhone'),
    city: strNull(o, 'city', 'City'),
    district: strNull(o, 'district', 'District'),
    addressDetails: strNull(o, 'addressDetails', 'AddressDetails'),
    hasData: bool(o, 'hasData', 'HasData'),
  };
}
