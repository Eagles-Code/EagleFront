import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import type { InventoryBalanceListItemDto } from './inventory-balance.model';
import { InventoryBalancesService } from './inventory-balances.service';
import { buildInventoryLedger, buildMultiWarehouseInventoryLedger } from './inventory-ledger.util';
import type { InventoryLedgerRow, InventoryLedgerTotals, InventoryMovementListItemDto } from './inventory-movement.model';
import { InventoryMovementsService } from './inventory-movements.service';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

const MOVEMENT_PAGE_SIZE = 200;
const BALANCE_PAGE_SIZE = 100;

export interface LoadInventoryItemLedgerParams {
  warehousePublicId?: string | null;
  productPublicId: string;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface InventoryItemLedgerResult {
  balance: InventoryBalanceListItemDto | null;
  balances: InventoryBalanceListItemDto[];
  movements: InventoryMovementListItemDto[];
  rows: InventoryLedgerRow[];
  totals: InventoryLedgerTotals;
  postedOpeningBalanceQty: number;
  allWarehouses: boolean;
}

@Injectable({ providedIn: 'root' })
export class InventoryItemLedgerService {
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly movementsApi = inject(InventoryMovementsService);

  load(params: LoadInventoryItemLedgerParams): Observable<InventoryItemLedgerResult> {
    const warehousePublicId = params.warehousePublicId?.trim() ?? '';
    const productPublicId = params.productPublicId.trim();
    const allWarehouses = !warehousePublicId;

    if (allWarehouses) {
      return forkJoin({
        balances: this.fetchAllBalances(productPublicId),
        movements: this.fetchAllMovementsAsc(null, productPublicId),
      }).pipe(
        map(({ balances, movements }) => {
          const closingByWarehouse = new Map<string, number | null>();
          for (const b of balances) {
            closingByWarehouse.set(
              normalizeGuidString(b.warehousePublicId).toLowerCase() || b.warehousePublicId.toLowerCase(),
              b.onHandQty,
            );
          }
          const ledger = buildMultiWarehouseInventoryLedger(movements, {
            fromUtc: params.fromUtc,
            toUtc: params.toUtc,
            closingBalanceByWarehousePublicId: closingByWarehouse,
          });
          return {
            balance: this.aggregateBalance(balances),
            balances,
            movements,
            rows: ledger.rows,
            totals: ledger.totals,
            postedOpeningBalanceQty: ledger.postedOpeningBalanceQty,
            allWarehouses: true,
          };
        }),
      );
    }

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
          balances: balance ? [balance] : [],
          movements,
          rows: ledger.rows,
          totals: ledger.totals,
          postedOpeningBalanceQty: ledger.postedOpeningBalanceQty,
          allWarehouses: false,
        };
      }),
    );
  }

  private aggregateBalance(balances: InventoryBalanceListItemDto[]): InventoryBalanceListItemDto | null {
    if (balances.length === 0) {
      return null;
    }
    const first = balances[0]!;
    const onHandQty = balances.reduce((sum, b) => sum + b.onHandQty, 0);
    const reservedQty = balances.reduce((sum, b) => sum + b.reservedQty, 0);
    const costNumerator = balances.reduce((sum, b) => sum + b.onHandQty * b.averageCost, 0);
    const averageCost = onHandQty > 0 ? costNumerator / onHandQty : 0;
    return {
      ...first,
      warehousePublicId: '',
      warehouseCode: '',
      onHandQty,
      reservedQty,
      averageCost,
    };
  }

  private fetchAllBalances(productPublicId: string): Observable<InventoryBalanceListItemDto[]> {
    return this.balancesApi
      .listPaged({ pageNumber: 1, pageSize: BALANCE_PAGE_SIZE, productPublicId })
      .pipe(
        switchMap((first) => {
          const pages = first.totalPages ?? 0;
          if (pages <= 1) {
            return of(first.items ?? []);
          }
          const rest = Array.from({ length: pages - 1 }, (_, i) =>
            this.balancesApi.listPaged({
              pageNumber: i + 2,
              pageSize: BALANCE_PAGE_SIZE,
              productPublicId,
            }),
          );
          return forkJoin(rest).pipe(
            map((results) => [...(first.items ?? []), ...results.flatMap((r) => r.items ?? [])]),
          );
        }),
      );
  }

  private fetchAllMovementsAsc(
    warehousePublicId: string | null,
    productPublicId: string,
  ): Observable<InventoryMovementListItemDto[]> {
    return this.movementsApi
      .listPaged({
        pageNumber: 1,
        pageSize: MOVEMENT_PAGE_SIZE,
        warehousePublicId: warehousePublicId ?? undefined,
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
              warehousePublicId: warehousePublicId ?? undefined,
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
