import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';

export interface OrgChartNode {
  employeePublicId: string;
  employeeCode: string;
  nameAr: string;
  nameEn: string;
  departmentNameAr: string | null;
  departmentNameEn: string | null;
  managerEmployeePublicId: string | null;
  managerNameAr: string | null;
  managerNameEn: string | null;
}

@Injectable({ providedIn: 'root' })
export class HrOrgChartService {
  private readonly http = inject(HttpClient);

  getTree(branchPublicId: string): Observable<OrgChartNode[]> {
    const params = new HttpParams().set('branchPublicId', branchPublicId);
    return this.http
      .get<ApiResponse<unknown>>('hr/org-chart', { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const list = Array.isArray(raw) ? raw : Array.isArray((raw as { nodes?: unknown }).nodes) ? (raw as { nodes: unknown[] }).nodes : [];
          return list.map((n) => {
            const o = n as Record<string, unknown>;
            return {
              employeePublicId: String(o['employeePublicId'] ?? o['EmployeePublicId'] ?? ''),
              employeeCode: String(o['employeeCode'] ?? o['EmployeeCode'] ?? ''),
              nameAr: String(o['nameAr'] ?? o['NameAr'] ?? ''),
              nameEn: String(o['nameEn'] ?? o['NameEn'] ?? ''),
              departmentNameAr: o['departmentNameAr'] ? String(o['departmentNameAr']) : null,
              departmentNameEn: o['departmentNameEn'] ? String(o['departmentNameEn']) : null,
              managerEmployeePublicId: o['managerEmployeePublicId'] ? String(o['managerEmployeePublicId'] ?? o['ManagerEmployeePublicId']) : null,
              managerNameAr: o['managerNameAr'] ? String(o['managerNameAr']) : null,
              managerNameEn: o['managerNameEn'] ? String(o['managerNameEn']) : null,
            };
          });
        }),
      );
  }
}
