import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  AccountingSettingDetailDto,
  AccountingSettingUpsertPayload,
} from '../models/accounting-setting.model';
import { normalizeAccountingSettingDetail } from './accounting-setting-dto-normalize';

function toUpsertBody(p: AccountingSettingUpsertPayload): Record<string, unknown> {
  return {
    DefaultSalesRevenueAccountPublicId: p.defaultSalesRevenueAccountPublicId,
    DefaultSalesReturnAccountPublicId: p.defaultSalesReturnAccountPublicId,
    DefaultPurchaseAccountPublicId: p.defaultPurchaseAccountPublicId,
    DefaultPurchaseReturnAccountPublicId: p.defaultPurchaseReturnAccountPublicId,
    MaintenanceRevenueAccountPublicId: p.maintenanceRevenueAccountPublicId,
    MaintenanceCogsAccountPublicId: p.maintenanceCogsAccountPublicId,
    MaintenanceInventoryAccountPublicId: p.maintenanceInventoryAccountPublicId,
    OpeningBalancesCounterpartAccountPublicId: p.openingBalancesCounterpartAccountPublicId,
    DefaultNotesReceivableAccountPublicId: p.defaultNotesReceivableAccountPublicId,
    DefaultNotesPayableAccountPublicId: p.defaultNotesPayableAccountPublicId,
    DefaultCardBankAccountPublicId: p.defaultCardBankAccountPublicId,
    DefaultInstapayBankAccountPublicId: p.defaultInstapayBankAccountPublicId,
    DefaultElectronicWalletPublicId: p.defaultElectronicWalletPublicId,
    AutoPostSalesInvoices: p.autoPostSalesInvoices,
    InventoryAdjustmentGainAccountPublicId: p.inventoryAdjustmentGainAccountPublicId,
    InventoryAdjustmentLossAccountPublicId: p.inventoryAdjustmentLossAccountPublicId,
    InventoryDamageExpenseAccountPublicId: p.inventoryDamageExpenseAccountPublicId,
    InventoryExpiryLossAccountPublicId: p.inventoryExpiryLossAccountPublicId,
    DefaultGrniAccountPublicId: p.defaultGrniAccountPublicId,
    DefaultCommissionExpenseAccountPublicId: p.defaultCommissionExpenseAccountPublicId,
    DefaultCommissionPayableAccountPublicId: p.defaultCommissionPayableAccountPublicId,
  };
}

@Injectable({ providedIn: 'root' })
export class AccountingSettingsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'accounting/settings';

  getByOrganization(organizationPublicId: string): Observable<AccountingSettingDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${this.base}/by-organization/${encodeURIComponent(organizationPublicId)}`,
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeAccountingSettingDetail(raw)),
      );
  }

  upsert(
    organizationPublicId: string,
    payload: AccountingSettingUpsertPayload,
  ): Observable<AccountingSettingDetailDto> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${this.base}/by-organization/${encodeURIComponent(organizationPublicId)}`,
        { OrganizationPublicId: organizationPublicId, ...toUpsertBody(payload) },
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeAccountingSettingDetail(raw)),
      );
  }
}
