import { Injectable, inject } from '@angular/core';
import { forkJoin, map, type Observable, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { AccountingSettingsService } from '../accounting/accounting-settings.service';
import type { ProductAccountsDto } from '../models/product.model';
import { OrganizationService } from '../organizations/organization.service';
import { mergeProductAccountFormValues } from '../products/product-account-defaults.util';
import { ProductsService } from '../products/products.service';
import { InventoryMovementType } from './inventory-movement.model';
import { InventoryMovementsService } from './inventory-movements.service';
import type { InventoryOpeningBalanceDraftLine } from './inventory-opening-balance.model';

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
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);

  /** True when an opening-balance movement already exists for warehouse/product/variant. */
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
    const variant = productVariantPublicId?.trim() || null;
    return this.movementsApi
      .listPaged({
        pageNumber: 1,
        pageSize: 20,
        warehousePublicId: wh,
        productPublicId: prod,
      })
      .pipe(
        map((page) =>
          page.items.some((m) => {
            if (m.movementType !== InventoryMovementType.OpeningBalance) {
              return false;
            }
            const rowVariant = m.productVariantPublicId?.trim() || null;
            return rowVariant === variant;
          }),
        ),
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
      openingMovements: wh
        ? this.movementsApi
            .listPaged({
              pageNumber: 1,
              pageSize: 20,
              warehousePublicId: wh,
              productPublicId: prod,
            })
            .pipe(catchError(() => of({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 })))
        : of({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 }),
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
      map(({ accounts, warehouses, openingMovements, settings }) => {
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
        const openingBalancePosted = openingMovements.items.some((m) => {
          if (m.movementType !== InventoryMovementType.OpeningBalance) {
            return false;
          }
          const rowVariant = m.productVariantPublicId?.trim() || null;
          return rowVariant === variant;
        });
        if (openingBalancePosted && !out.some((i) => i.code === 'duplicateBalance')) {
          out.push({ code: 'duplicateBalance', blocking: true });
        }
        return out;
      }),
    );
  }
}
