import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import type { InventoryBalanceListItemDto } from './inventory-balance.model';
import { InventoryBalancesService } from './inventory-balances.service';
import { buildInventoryLedger } from './inventory-ledger.util';
import type { InventoryLedgerRow, InventoryLedgerTotals, InventoryMovementListItemDto } from './inventory-movement.model';
import { InventoryMovementsService } from './inventory-movements.service';

const MOVEMENT_PAGE_SIZE = 200;

export interface LoadInventoryItemLedgerParams {
  warehousePublicId: string;
  productPublicId: string;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface InventoryItemLedgerResult {
  balance: InventoryBalanceListItemDto | null;
  movements: InventoryMovementListItemDto[];
  rows: InventoryLedgerRow[];
  totals: InventoryLedgerTotals;
  postedOpeningBalanceQty: number;
}

@Injectable({ providedIn: 'root' })
export class InventoryItemLedgerService {
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly movementsApi = inject(InventoryMovementsService);

  load(params: LoadInventoryItemLedgerParams): Observable<InventoryItemLedgerResult> {
    const warehousePublicId = params.warehousePublicId.trim();
    const productPublicId = params.productPublicId.trim();

    return forkJoin({
      balance: this.balancesApi
        .listPaged({ pageNumber: 1, pageSize: 10, warehousePublicId, productPublicId })
        .pipe(map((page) => page.items?.[0] ?? null)),
      movements: this.fetchAllMovementsAsc(warehousePublicId, productPublicId),
    }).pipe(
      map(({ balance, movements }) => {
        const ledger = buildInventoryLedger(movements, {
          fromUtc: params.fromUtc,
          toUtc: params.toUtc,
          closingBalance: balance?.onHandQty ?? null,
        });
        return {
          balance,
          movements,
          rows: ledger.rows,
          totals: ledger.totals,
          postedOpeningBalanceQty: ledger.postedOpeningBalanceQty,
        };
      }),
    );
  }

  private fetchAllMovementsAsc(
    warehousePublicId: string,
    productPublicId: string,
  ): Observable<InventoryMovementListItemDto[]> {
    return this.movementsApi
      .listPaged({
        pageNumber: 1,
        pageSize: MOVEMENT_PAGE_SIZE,
        warehousePublicId,
        productPublicId,
        descending: false,
      })
      .pipe(
        switchMap((first) => {
          const pages = first.totalPages ?? 0;
          if (pages <= 1) {
            return of(first.items ?? []);
          }
          const rest = Array.from({ length: pages - 1 }, (_, i) =>
            this.movementsApi.listPaged({
              pageNumber: i + 2,
              pageSize: MOVEMENT_PAGE_SIZE,
              warehousePublicId,
              productPublicId,
              descending: false,
            }),
          );
          return forkJoin(rest).pipe(
            map((results) => [...(first.items ?? []), ...results.flatMap((r) => r.items ?? [])]),
          );
        }),
      );
  }
}
