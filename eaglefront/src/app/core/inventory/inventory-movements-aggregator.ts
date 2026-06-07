import { Injectable, inject } from '@angular/core';
import { forkJoin, from, Observable, of } from 'rxjs';
import { map, mergeMap, switchMap, toArray } from 'rxjs/operators';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type { InventoryMovementListItemDto } from './inventory-movement.model';
import { InventoryBalancesService } from './inventory-balances.service';
import { InventoryMovementsService } from './inventory-movements.service';

const BALANCE_PAGE_SIZE = 100;
const MOVEMENT_FETCH_PAGE_SIZE = 200;
const FAN_OUT_CONCURRENCY = 6;
export const MOVEMENTS_MAX_PRODUCTS_WARN = 80;

export interface LoadWarehouseMovementsResult {
  items: InventoryMovementListItemDto[];
  productCount: number;
  tooManyProducts: boolean;
}

@Injectable({ providedIn: 'root' })
export class InventoryMovementsAggregator {
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly movementsApi = inject(InventoryMovementsService);

  loadMovements(params: {
    warehousePublicId: string;
    productPublicId?: string | null;
    fromUtc?: string | null;
    toUtc?: string | null;
  }): Observable<LoadWarehouseMovementsResult> {
    const wh = params.warehousePublicId.trim();
    const prod = params.productPublicId?.trim();
    if (prod) {
      return this.fetchAllMovementsForProduct(wh, prod, params.fromUtc, params.toUtc).pipe(
        map((items) => ({
          items: sortMovements(items),
          productCount: 1,
          tooManyProducts: false,
        })),
      );
    }
    return this.fetchProductIdsInWarehouse(wh).pipe(
      switchMap(({ productIds, tooManyProducts }) => {
        if (productIds.length === 0) {
          return of({ items: [], productCount: 0, tooManyProducts });
        }
        return from(productIds).pipe(
          mergeMap(
            (productPublicId) =>
              this.fetchAllMovementsForProduct(wh, productPublicId, params.fromUtc, params.toUtc),
            FAN_OUT_CONCURRENCY,
          ),
          toArray(),
          map((arrays) => ({
            items: sortMovements(arrays.flat()),
            productCount: productIds.length,
            tooManyProducts,
          })),
        );
      }),
    );
  }

  private fetchProductIdsInWarehouse(
    warehousePublicId: string,
  ): Observable<{ productIds: string[]; tooManyProducts: boolean }> {
    return this.balancesApi
      .listPaged({
        pageNumber: 1,
        pageSize: BALANCE_PAGE_SIZE,
        warehousePublicId,
      })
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
              warehousePublicId,
            }),
          );
          return forkJoin(rest).pipe(
            map((results) => [...(first.items ?? []), ...results.flatMap((r) => r.items ?? [])]),
          );
        }),
        map((balances) => {
          const ids = new Set<string>();
          for (const b of balances) {
            const pid = normalizeGuidString(b.productPublicId) || b.productPublicId;
            if (pid) {
              ids.add(pid);
            }
          }
          const productIds = [...ids];
          return {
            productIds,
            tooManyProducts: productIds.length > MOVEMENTS_MAX_PRODUCTS_WARN,
          };
        }),
      );
  }

  private fetchAllMovementsForProduct(
    warehousePublicId: string,
    productPublicId: string,
    fromUtc?: string | null,
    toUtc?: string | null,
  ): Observable<InventoryMovementListItemDto[]> {
    return this.movementsApi
      .listPaged({
        pageNumber: 1,
        pageSize: MOVEMENT_FETCH_PAGE_SIZE,
        warehousePublicId,
        productPublicId,
        fromUtc,
        toUtc,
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
              pageSize: MOVEMENT_FETCH_PAGE_SIZE,
              warehousePublicId,
              productPublicId,
              fromUtc,
              toUtc,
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

function sortMovements(items: InventoryMovementListItemDto[]): InventoryMovementListItemDto[] {
  return [...items].sort((a, b) => {
    const da = new Date(a.movementDate).getTime();
    const db = new Date(b.movementDate).getTime();
    if (da !== db) {
      return da - db;
    }
    return a.publicId.localeCompare(b.publicId);
  });
}
