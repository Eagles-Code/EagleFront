import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  EmployeeContactInfoDto,
  EmployeeContactInfoUpsertPayload,
} from '../models/employee.model';
import { normalizeEmployeeContactInfo } from './employee-dto-normalize';

function toUpsertBody(p: EmployeeContactInfoUpsertPayload): Record<string, unknown> {
  return {
    PersonalMobile: p.personalMobile,
    PersonalEmail: p.personalEmail,
    EmergencyContactName: p.emergencyContactName,
    EmergencyRelationship: p.emergencyRelationship,
    EmergencyPhone: p.emergencyPhone,
    City: p.city,
    District: p.district,
    AddressDetails: p.addressDetails,
  };
}

@Injectable({ providedIn: 'root' })
export class EmployeeContactInfoService {
  private readonly http = inject(HttpClient);

  private path(employeePublicId: string): string {
    return `hr/employees/${encodeURIComponent(employeePublicId)}/contact-info`;
  }

  get(employeePublicId: string): Observable<EmployeeContactInfoDto> {
    return this.http
      .get<ApiResponse<unknown>>(this.path(employeePublicId))
      .pipe(map(unwrapApiResponse), map((raw) => normalizeEmployeeContactInfo(raw)));
  }

  upsert(employeePublicId: string, body: EmployeeContactInfoUpsertPayload): Observable<EmployeeContactInfoDto> {
    return this.http
      .put<ApiResponse<unknown>>(this.path(employeePublicId), toUpsertBody(body))
      .pipe(map(unwrapApiResponse), map((raw) => normalizeEmployeeContactInfo(raw)));
  }
}
