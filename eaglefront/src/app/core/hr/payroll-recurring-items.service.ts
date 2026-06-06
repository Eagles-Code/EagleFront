import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';

export interface PayrollRecurringItemDto {
  publicId: string;
  employeePublicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  itemType: number;
  amount: number;
  isEarning: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface PayrollRecurringUpsertPayload {
  employeePublicId: string;
  branchPublicId: string;
  itemType: number;
  amount: number;
  isEarning: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
}

@Injectable({ providedIn: 'root' })
export class PayrollRecurringItemsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/payroll-recurring-items';

  list(branchPublicId: string, pageNumber: number, pageSize: number): Observable<PagedResult<PayrollRecurringItemDto>> {
    const params = new HttpParams()
      .set('branchPublicId', branchPublicId)
      .set('PageNumber', String(pageNumber))
      .set('PageSize', String(pageSize));
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => this.normalizePaged(raw)),
    );
  }

  create(body: PayrollRecurringUpsertPayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, this.toBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        if (typeof raw === 'string') return raw;
        const o = raw as Record<string, unknown>;
        return String(o['publicId'] ?? o['PublicId'] ?? o['value'] ?? o['Value'] ?? '');
      }),
    );
  }

  update(publicId: string, body: PayrollRecurringUpsertPayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, this.toBody(body)).pipe(
      map(() => undefined),
    );
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(map(() => undefined));
  }

  applyToRun(runPublicId: string): Observable<{ itemsCreated: number }> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/apply-to-run/${encodeURIComponent(runPublicId)}`, {})
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const o = raw as Record<string, unknown>;
          return { itemsCreated: Number(o['itemsCreated'] ?? o['ItemsCreated'] ?? 0) };
        }),
      );
  }

  private toBody(p: PayrollRecurringUpsertPayload): Record<string, unknown> {
    return {
      EmployeePublicId: p.employeePublicId,
      BranchPublicId: p.branchPublicId,
      ItemType: p.itemType,
      Amount: p.amount,
      IsEarning: p.isEarning,
      EffectiveFrom: p.effectiveFrom,
      EffectiveTo: p.effectiveTo ?? null,
      IsActive: p.isActive,
    };
  }

  private normalizePaged(raw: unknown): PagedResult<PayrollRecurringItemDto> {
    const o = raw as Record<string, unknown>;
    const itemsRaw = o['items'] ?? o['Items'] ?? [];
    const items = (Array.isArray(itemsRaw) ? itemsRaw : []).map((row) => this.normalizeItem(row));
    return {
      items,
      totalCount: Number(o['totalCount'] ?? o['TotalCount'] ?? items.length),
      pageNumber: Number(o['pageNumber'] ?? o['PageNumber'] ?? 1),
      pageSize: Number(o['pageSize'] ?? o['PageSize'] ?? items.length),
      totalPages: Number(o['totalPages'] ?? o['TotalPages'] ?? 1),
    };
  }

  private normalizeItem(raw: unknown): PayrollRecurringItemDto {
    const o = raw as Record<string, unknown>;
    return {
      publicId: String(o['publicId'] ?? o['PublicId'] ?? ''),
      employeePublicId: String(o['employeePublicId'] ?? o['EmployeePublicId'] ?? ''),
      employeeCode: String(o['employeeCode'] ?? o['EmployeeCode'] ?? ''),
      employeeNameAr: String(o['employeeNameAr'] ?? o['EmployeeNameAr'] ?? ''),
      employeeNameEn: String(o['employeeNameEn'] ?? o['EmployeeNameEn'] ?? ''),
      itemType: Number(o['itemType'] ?? o['ItemType'] ?? 1),
      amount: Number(o['amount'] ?? o['Amount'] ?? 0),
      isEarning: Boolean(o['isEarning'] ?? o['IsEarning'] ?? true),
      effectiveFrom: String(o['effectiveFrom'] ?? o['EffectiveFrom'] ?? ''),
      effectiveTo: (o['effectiveTo'] ?? o['EffectiveTo']) ? String(o['effectiveTo'] ?? o['EffectiveTo']) : null,
      isActive: Boolean(o['isActive'] ?? o['IsActive'] ?? true),
    };
  }
}
