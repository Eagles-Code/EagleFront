import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import type { InventoryBalanceListItemDto } from './inventory-balance.model';
import { InventoryBalancesService } from './inventory-balances.service';
import { totalOnHandQty } from './product-inventory-qty.util';

const BALANCE_PAGE_SIZE = 500;

@Injectable({ providedIn: 'root' })
export class ProductInventorySnapshotService {
  private readonly balancesApi = inject(InventoryBalancesService);

  /** All balance rows for one product (all warehouses and variants). */
  listBalancesForProduct(productPublicId: string): Observable<InventoryBalanceListItemDto[]> {
    const id = productPublicId.trim();
    if (!id) {
      return of([]);
    }
    return this.balancesApi
      .listPaged({
        pageNumber: 1,
        pageSize: BALANCE_PAGE_SIZE,
        productPublicId: id,
      })
      .pipe(
        map((page) => page.items ?? []),
        catchError(() => of([])),
      );
  }

  /** Total on-hand per product id (parallel calls, one per id). */
  loadOnHandTotalsByProductIds(
    productPublicIds: readonly string[],
  ): Observable<Map<string, number>> {
    const ids = [...new Set(productPublicIds.map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0) {
      return of(new Map());
    }
    return forkJoin(
      ids.map((id) =>
        this.listBalancesForProduct(id).pipe(
          map((balances) => ({ id, total: totalOnHandQty(balances) })),
        ),
      ),
    ).pipe(
      map((rows) => {
        const map = new Map<string, number>();
        for (const { id, total } of rows) {
          map.set(id, total);
        }
        return map;
      }),
    );
  }
}
