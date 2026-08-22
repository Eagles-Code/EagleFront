import { Injectable, inject } from '@angular/core';
import { forkJoin, map, type Observable, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { AccountingSettingsService } from '../accounting/accounting-settings.service';
import type { ProductAccountsDto } from '../models/product.model';
import { OrganizationService } from '../organizations/organization.service';
import { mergeProductAccountFormValues } from '../products/product-account-defaults.util';
import { ProductsService } from '../products/products.service';
import { InventoryBalancesService } from './inventory-balances.service';
import {
  InventoryMovementType,
  type InventoryMovementListItemDto,
} from './inventory-movement.model';
import { InventoryMovementsService } from './inventory-movements.service';
import type { InventoryOpeningBalanceDraftLine } from './inventory-opening-balance.model';

const MOVEMENT_PAGE_SIZE = 200;

const emptyProductAccounts = (): ProductAccountsDto => ({
  inventoryAccountPublicId: null,
  revenueAccountPublicId: null,
  cogsAccountPublicId: null,
  purchaseAccountPublicId: null,
  returnRevenueAccountPublicId: null,
  returnPurchaseAccountPublicId: null,
});

export type OpeningBalancePreflightIssueCode =
  | 'noInventoryAccount'
  | 'noCounterpartAccount'
  | 'warehouseNotLinked'
  | 'duplicateBalance'
  | 'stockExists'
  | 'notTracked';

export interface OpeningBalancePreflightIssue {
  code: OpeningBalancePreflightIssueCode;
  blocking: boolean;
}

export interface OpeningBalancePreflightContext {
  warehousePublicId: string;
  productPublicId: string;
  productVariantPublicId?: string | null;
  trackInventory: boolean;
  /** When true, multiple draft lines per product are allowed (one serial each). */
  hasSerial?: boolean;
  draftLines: readonly InventoryOpeningBalanceDraftLine[];
}

@Injectable({ providedIn: 'root' })
export class InventoryOpeningBalancePreflightService {
  private readonly productsApi = inject(ProductsService);
  private readonly movementsApi = inject(InventoryMovementsService);
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);

  /** True when opening balance or any prior inventory entry blocks a new opening balance. */
  hasOpeningBalancePosted(
    warehousePublicId: string,
    productPublicId: string,
    productVariantPublicId?: string | null,
  ): Observable<boolean> {
    const wh = warehousePublicId.trim();
    const prod = productPublicId.trim();
    if (!wh || !prod) {
      return of(false);
    }
    return this.resolveInventoryEntryBlock(wh, prod, productVariantPublicId).pipe(
      map((block) => block.openingBalancePosted || block.stockExists),
      catchError(() => of(false)),
    );
  }

  /** Runs API checks for a product/warehouse before add or save. */
  check(ctx: OpeningBalancePreflightContext): Observable<OpeningBalancePreflightIssue[]> {
    const issues: OpeningBalancePreflightIssue[] = [];

    if (!ctx.trackInventory) {
      issues.push({ code: 'notTracked', blocking: true });
      return of(issues);
    }

    const wh = ctx.warehousePublicId.trim();
    const prod = ctx.productPublicId.trim();
    const variant = ctx.productVariantPublicId?.trim() || null;

    if (!ctx.hasSerial) {
      const duplicateInDraft = ctx.draftLines.some(
        (l) =>
          l.warehousePublicId === wh &&
          l.productPublicId === prod &&
          (l.productVariantPublicId?.trim() || null) === variant,
      );
      if (duplicateInDraft) {
        issues.push({ code: 'duplicateBalance', blocking: true });
      }
    }

    return forkJoin({
      accounts: this.productsApi.getAccounts(prod).pipe(catchError(() => of(null))),
      warehouses: this.productsApi.listWarehouses(prod).pipe(catchError(() => of([]))),
      inventoryBlock: wh
        ? this.resolveInventoryEntryBlock(wh, prod, variant).pipe(
            catchError(() => of({ openingBalancePosted: false, stockExists: false })),
          )
        : of({ openingBalancePosted: false, stockExists: false }),
      settings: this.orgApi.getLookup().pipe(
        catchError(() => of([])),
        switchMap((orgs) => {
          const orgId = orgs[0]?.publicId?.trim() ?? '';
          if (!orgId) {
            return of(null);
          }
          return this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)));
        }),
      ),
    }).pipe(
      map(({ accounts, warehouses, inventoryBlock, settings }) => {
        const out = [...issues];
        const mergedAccounts = mergeProductAccountFormValues(accounts ?? emptyProductAccounts(), settings);
        if (!mergedAccounts.inventoryAccountPublicId.trim()) {
          out.push({ code: 'noInventoryAccount', blocking: true });
        }
        if (!settings?.openingBalancesCounterpartAccountPublicId?.trim()) {
          out.push({ code: 'noCounterpartAccount', blocking: true });
        }
        if (wh && !warehouses.some((w) => w.warehousePublicId === wh)) {
          out.push({ code: 'warehouseNotLinked', blocking: true });
        }
        if (
          inventoryBlock.openingBalancePosted &&
          !out.some((i) => i.code === 'duplicateBalance' || i.code === 'stockExists')
        ) {
          out.push({ code: 'duplicateBalance', blocking: true });
        } else if (
          inventoryBlock.stockExists &&
          !out.some((i) => i.code === 'duplicateBalance' || i.code === 'stockExists')
        ) {
          out.push({ code: 'stockExists', blocking: true });
        }
        return out;
      }),
    );
  }

  private resolveInventoryEntryBlock(
    warehousePublicId: string,
    productPublicId: string,
    productVariantPublicId?: string | null,
  ): Observable<{ openingBalancePosted: boolean; stockExists: boolean }> {
    const variant = productVariantPublicId?.trim() || null;
    const variantMatches = (rowVariant: string | null | undefined) =>
      (rowVariant?.trim() || null) === variant;

    return forkJoin({
      movements: this.fetchAllMovementsAsc(warehousePublicId, productPublicId),
      balances: this.balancesApi
        .listPaged({
          pageNumber: 1,
          pageSize: 50,
          warehousePublicId,
          productPublicId,
        })
        .pipe(catchError(() => of({ items: [], pageNumber: 1, pageSize: 50, totalCount: 0, totalPages: 0 }))),
    }).pipe(
      map(({ movements, balances }) => {
        const variantMovements = movements.filter((m) => variantMatches(m.productVariantPublicId));
        const openingBalancePosted = variantMovements.some(
          (m) => m.movementType === InventoryMovementType.OpeningBalance,
        );
        const balanceRows = (balances.items ?? []).filter((b) => variantMatches(b.productVariantPublicId));
        const stockExists =
          variantMovements.length > 0 ||
          balanceRows.some(
            (b) =>
              b.onHandQty > 0 ||
              (typeof b.lastMovementAt === 'string' && b.lastMovementAt.trim().length > 0),
          );
        return { openingBalancePosted, stockExists };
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
        catchError(() => of([])),
      );
  }
}
