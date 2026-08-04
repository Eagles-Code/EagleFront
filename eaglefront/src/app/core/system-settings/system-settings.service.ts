import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, switchMap } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

export interface SystemSettingLookupItem {
  publicId: string;
  key: string;
  value: string | null;
}

/** Keys used for accounting auto-post toggles (SystemSettings table). */
export const ACCOUNTING_AUTO_POST_SETTING_KEYS = {
  sales: 'Core.Accounting.AutoPost.Sales',
  purchases: 'Core.Accounting.AutoPost.Purchases',
} as const;

/** Keys used for HR payroll accounting (SystemSettings table). */
export const PAYROLL_SYSTEM_SETTING_KEYS = {
  autoPostToAccounting: 'Core.Hr.Payroll.AutoPostToAccounting',
  payrollExpenseAccountPublicId: 'Accounting.PayrollExpenseAccountPublicId',
} as const;

/** Treasury posting toggle (SystemSettings table). */
export const TREASURY_SETTING_KEYS = {
  postingEnabled: 'Core.Treasury.Posting.Enabled',
} as const;

/** Parent GL group accounts for partner/treasury sub-ledgers. */
export const LEDGER_PARENT_SETTING_KEYS = {
  customers: 'Accounting.CustomerLedgerParentAccountPublicId',
  suppliers: 'Accounting.SupplierLedgerParentAccountPublicId',
  banks: 'Accounting.BankLedgerParentAccountPublicId',
  cash: 'Accounting.CashLedgerParentAccountPublicId',
  wallets: 'Accounting.WalletLedgerParentAccountPublicId',
} as const;

function normalizeLookupItem(raw: unknown): SystemSettingLookupItem {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const key = String(o['key'] ?? o['Key'] ?? '');
  const valueRaw = o['value'] ?? o['Value'];
  return {
    publicId: normalizeGuidString(String(o['publicId'] ?? o['PublicId'] ?? '')) || String(o['publicId'] ?? ''),
    key,
    value: valueRaw === null || valueRaw === undefined ? null : String(valueRaw),
  };
}

@Injectable({ providedIn: 'root' })
export class SystemSettingsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'system-settings';

  lookup(): Observable<SystemSettingLookupItem[]> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeLookupItem(row))),
    );
  }

  updateValue(publicId: string, key: string, value: string | null): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, {
        Key: key,
        Value: value,
      })
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  updateByKey(key: string, value: string | null): Observable<void> {
    return this.lookup().pipe(
      switchMap((items) => {
        const row = items.find((i) => i.key === key);
        if (!row?.publicId) {
          throw new ApiBusinessError(`System setting not found: ${key}`, null, null);
        }
        return this.updateValue(row.publicId, key, value);
      }),
    );
  }

  updateMany(updates: readonly { key: string; value: string | null }[]): Observable<void> {
    if (updates.length === 0) {
      return new Observable((sub) => {
        sub.next();
        sub.complete();
      });
    }
    return forkJoin(updates.map((u) => this.updateByKey(u.key, u.value))).pipe(map(() => undefined));
  }
}
