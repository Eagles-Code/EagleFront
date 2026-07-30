import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse, unwrapNullableApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ProductAccountsDto,
  ProductAccountsUpsertPayload,
  ProductBarcodeCreatePayload,
  ProductBarcodeDetailDto,
  ProductBarcodeUpdatePayload,
  ProductCreatePayload,
  ProductDetailDto,
  ProductListItemDto,
  ProductLookupItem,
  ProductPriceMovementsQuery,
  ProductPricingResultDto,
  ProductUnitConversionCreatePayload,
  ProductUnitPriceDetailDto,
  ProductUnitPriceUpsertPayload,
  ProductPriceMovementDto,
  ProductUnitConversionDetailDto,
  ProductUpdatePayload,
  ProductVariantCreatePayload,
  ProductVariantDetailDto,
  ProductVariantUpdatePayload,
  ProductWarehouseLinkDto,
  ProductsListQuery,
  ProductsLookupQuery,
  ProductVariantsListQuery,
} from '../models/product.model';
import {
  extractCreatedPublicId,
  normalizePagedProductResult,
  normalizePagedVariants,
  normalizeProductAccounts,
  normalizeProductBarcode,
  normalizeProductBarcodeList,
  normalizeProductDetail,
  normalizeProductLookupList,
  normalizePagedProductPriceMovements,
  normalizePagedProductUnitConversions,
  normalizeProductPricingResult,
  normalizeProductUnitConversion,
  normalizeProductUnitPriceList,
  normalizeProductUnitConversionList,
  normalizeProductVariant,
  normalizeProductWarehouseList,
} from './product-dto-normalize';

function appendIfPresent(fd: FormData, key: string, value: string): void {
  fd.append(key, value);
}

/** List endpoints for product sub-resources are paged on the API. */
function productSubResourceListParams(): HttpParams {
  return new HttpParams().set('PageNumber', '1').set('PageSize', '100');
}

function appendOptionalGuid(fd: FormData, key: string, value: string | null | undefined): void {
  if (value?.trim()) {
    fd.append(key, value.trim());
  }
}

function toProductCreateFormData(p: ProductCreatePayload): FormData {
  const fd = new FormData();
  if (p.sku?.trim()) {
    appendIfPresent(fd, 'SKU', p.sku.trim());
  }
  if (p.barcode !== undefined && p.barcode !== null) {
    appendIfPresent(fd, 'Barcode', p.barcode.trim());
  }
  appendIfPresent(fd, 'NameAr', p.nameAr);
  appendIfPresent(fd, 'NameEn', p.nameEn);
  appendIfPresent(fd, 'CategoryPublicId', p.categoryPublicId);
  appendOptionalGuid(fd, 'BrandPublicId', p.brandPublicId);
  appendIfPresent(fd, 'BaseUnitPublicId', p.baseUnitPublicId);
  appendOptionalGuid(fd, 'PurchaseUnitPublicId', p.purchaseUnitPublicId);
  appendOptionalGuid(fd, 'SalesUnitPublicId', p.salesUnitPublicId);
  appendOptionalGuid(fd, 'TaxRatePublicId', p.taxRatePublicId);
  if (p.productType !== undefined && p.productType !== null) {
    appendIfPresent(fd, 'ProductType', String(p.productType));
  }
  if (p.trackInventory !== undefined) {
    appendIfPresent(fd, 'TrackInventory', p.trackInventory ? 'true' : 'false');
  }
  if (p.allowNegativeStock !== undefined) {
    appendIfPresent(fd, 'AllowNegativeStock', p.allowNegativeStock ? 'true' : 'false');
  }
  if (p.hasExpiry !== undefined) {
    appendIfPresent(fd, 'HasExpiry', p.hasExpiry ? 'true' : 'false');
  }
  if (p.hasBatch !== undefined) {
    appendIfPresent(fd, 'HasBatch', p.hasBatch ? 'true' : 'false');
  }
  if (p.hasSerial !== undefined) {
    appendIfPresent(fd, 'HasSerial', p.hasSerial ? 'true' : 'false');
  }
  if (p.isVariantProduct !== undefined) {
    appendIfPresent(fd, 'IsVariantProduct', p.isVariantProduct ? 'true' : 'false');
  }
  if (p.barcodeBehaviorType !== undefined) {
    appendIfPresent(fd, 'BarcodeBehaviorType', String(p.barcodeBehaviorType));
  }
  if (p.defaultBarcodeType !== undefined) {
    appendIfPresent(fd, 'DefaultBarcodeType', String(p.defaultBarcodeType));
  }
  if (p.minStockQty !== undefined) {
    appendIfPresent(fd, 'MinStockQty', String(p.minStockQty));
  }
  if (p.reorderQty !== undefined) {
    appendIfPresent(fd, 'ReorderQty', String(p.reorderQty));
  }
  appendIfPresent(fd, 'CurrencyPublicId', p.currencyPublicId);
  appendIfPresent(fd, 'PurchasePrice', String(p.purchasePrice));
  appendIfPresent(fd, 'SalePrice', String(p.salePrice));
  if (p.logoImage) {
    fd.append('LogoImage', p.logoImage, p.logoImage.name);
  }
  return fd;
}

function toProductUpdateFormData(p: ProductUpdatePayload): FormData {
  const fd = toProductCreateFormData(p);
  appendIfPresent(fd, 'Code', p.code);
  appendIfPresent(fd, 'IsActive', p.isActive ? 'true' : 'false');
  return fd;
}

function apiSucceeded(res: ApiResponse<unknown>): boolean {
  const r = res as ApiResponse<unknown> & { Succeeded?: boolean };
  return r.succeeded === true || r.Succeeded === true;
}

function toAccountsBody(p: ProductAccountsUpsertPayload): Record<string, unknown> {
  const inventory = p.inventoryAccountPublicId ?? null;
  const revenue = p.revenueAccountPublicId ?? null;
  const cogs = p.cogsAccountPublicId ?? null;
  const purchase = p.purchaseAccountPublicId ?? null;
  const returnRevenue = p.returnRevenueAccountPublicId ?? null;
  const returnPurchase = p.returnPurchaseAccountPublicId ?? null;
  return {
    inventoryAccountPublicId: inventory,
    revenueAccountPublicId: revenue,
    cogsAccountPublicId: cogs,
    purchaseAccountPublicId: purchase,
    returnRevenueAccountPublicId: returnRevenue,
    returnPurchaseAccountPublicId: returnPurchase,
    InventoryAccountPublicId: inventory,
    RevenueAccountPublicId: revenue,
    CogsAccountPublicId: cogs,
    PurchaseAccountPublicId: purchase,
    ReturnRevenueAccountPublicId: returnRevenue,
    ReturnPurchaseAccountPublicId: returnPurchase,
  };
}

function emptyProductAccounts(): ProductAccountsDto {
  return {
    inventoryAccountPublicId: null,
    revenueAccountPublicId: null,
    cogsAccountPublicId: null,
    purchaseAccountPublicId: null,
    returnRevenueAccountPublicId: null,
    returnPurchaseAccountPublicId: null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProductsService {
  private readonly http = inject(HttpClient);

  private productPath(publicId: string): string {
    return `products/${encodeURIComponent(publicId)}`;
  }

  listPaged(query: ProductsListQuery): Observable<PagedResult<ProductListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.sortBy?.trim()) {
      params = params.set('SortBy', query.sortBy.trim());
    }
    if (query.descending !== undefined && query.descending !== null) {
      params = params.set('Descending', String(query.descending));
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    if (query.categoryPublicId?.trim()) {
      params = params.set('CategoryPublicId', query.categoryPublicId.trim());
    }
    if (query.includeSubcategoriesOfCategory !== undefined) {
      params = params.set('IncludeSubcategoriesOfCategory', String(query.includeSubcategoriesOfCategory));
    }
    if (query.brandPublicId?.trim()) {
      params = params.set('BrandPublicId', query.brandPublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>('products', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedProductResult(raw)),
    );
  }

  lookup(query: ProductsLookupQuery = {}): Observable<ProductLookupItem[]> {
    let params = new HttpParams();
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    if (query.categoryPublicId?.trim()) {
      params = params.set('CategoryPublicId', query.categoryPublicId.trim());
    }
    if (query.includeSubcategoriesOfCategory !== undefined) {
      params = params.set('IncludeSubcategoriesOfCategory', String(query.includeSubcategoriesOfCategory));
    }
    if (query.brandPublicId?.trim()) {
      params = params.set('BrandPublicId', query.brandPublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>('products/lookup', { params }).pipe(
      map((res) => normalizeProductLookupList(extractApiList(res))),
    );
  }

  getByPublicId(publicId: string): Observable<ProductDetailDto> {
    return this.http.get<ApiResponse<unknown>>(this.productPath(publicId)).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeProductDetail(raw)),
    );
  }

  create(body: ProductCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>('products', toProductCreateFormData(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing product id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: ProductUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(this.productPath(publicId), toProductUpdateFormData(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(this.productPath(publicId))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  listWarehouses(productPublicId: string): Observable<ProductWarehouseLinkDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/warehouses`)
      .pipe(map((res) => normalizeProductWarehouseList(extractApiList(res))));
  }

  linkWarehouse(productPublicId: string, warehousePublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/warehouses`, {
        warehousePublicId,
        WarehousePublicId: warehousePublicId,
      })
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  unlinkWarehouse(productPublicId: string, warehousePublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/warehouses/${encodeURIComponent(warehousePublicId)}`,
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  getAccounts(productPublicId: string): Observable<ProductAccountsDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/accounts`)
      .pipe(
        map(unwrapNullableApiResponse),
        map((raw) => (raw ? normalizeProductAccounts(raw) : emptyProductAccounts())),
      );
  }

  upsertAccounts(productPublicId: string, body: ProductAccountsUpsertPayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/accounts`, toAccountsBody(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  listVariants(productPublicId: string, query: ProductVariantsListQuery): Observable<PagedResult<ProductVariantDetailDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.includeInactive !== undefined) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/variants`, { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizePagedVariants(raw)),
      );
  }

  getVariant(productPublicId: string, variantPublicId: string): Observable<ProductVariantDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/variants/${encodeURIComponent(variantPublicId)}`,
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeProductVariant(raw)),
      );
  }

  createVariant(productPublicId: string, body: ProductVariantCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/variants`, {
        Code: body.code,
        NameAr: body.nameAr,
        NameEn: body.nameEn,
        Barcode: body.barcode ?? null,
        SKU: body.sku ?? null,
        Size: body.size ?? null,
        Color: body.color ?? null,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing variant id in response', null, null);
          }
          return id;
        }),
      );
  }

  updateVariant(
    productPublicId: string,
    variantPublicId: string,
    body: ProductVariantUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/variants/${encodeURIComponent(variantPublicId)}`,
        {
          Code: body.code,
          NameAr: body.nameAr,
          NameEn: body.nameEn,
          Barcode: body.barcode ?? null,
          SKU: body.sku ?? null,
          Size: body.size ?? null,
          Color: body.color ?? null,
          IsActive: body.isActive,
        },
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  deleteVariant(productPublicId: string, variantPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/variants/${encodeURIComponent(variantPublicId)}`,
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  listBarcodes(productPublicId: string): Observable<ProductBarcodeDetailDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/barcodes`, {
        params: productSubResourceListParams(),
      })
      .pipe(map((res) => normalizeProductBarcodeList(extractApiList(res))));
  }

  createBarcode(productPublicId: string, body: ProductBarcodeCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/barcodes`, {
        UnitPublicId: body.unitPublicId ?? null,
        Barcode: body.barcode,
        BarcodeType: body.barcodeType ?? 2,
        ValueSource: body.valueSource ?? null,
        IsPrimary: body.isPrimary ?? false,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing barcode id in response', null, null);
          }
          return id;
        }),
      );
  }

  updateBarcode(
    productPublicId: string,
    barcodePublicId: string,
    body: ProductBarcodeUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/barcodes/${encodeURIComponent(barcodePublicId)}`,
        {
          UnitPublicId: body.unitPublicId ?? null,
          Barcode: body.barcode,
          BarcodeType: body.barcodeType ?? 2,
          ValueSource: body.valueSource ?? null,
          IsPrimary: body.isPrimary ?? false,
          IsActive: body.isActive,
        },
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  deleteBarcode(productPublicId: string, barcodePublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/barcodes/${encodeURIComponent(barcodePublicId)}`,
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  getPricing(productPublicId: string, unitPublicId: string): Observable<ProductPricingResultDto> {
    const params = new HttpParams().set('unitPublicId', unitPublicId);
    return this.http
      .get<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/pricing`, { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeProductPricingResult(raw)),
      );
  }

  listUnitPrices(productPublicId: string): Observable<ProductUnitPriceDetailDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/unit-prices`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeProductUnitPriceList(raw)),
      );
  }

  upsertUnitPrice(productPublicId: string, body: ProductUnitPriceUpsertPayload): Observable<string> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/unit-prices`, {
        UnitPublicId: body.unitPublicId,
        PurchasePrice: body.purchasePrice,
        SalePrice: body.salePrice,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing unit price id in response', null, null);
          }
          return id;
        }),
      );
  }

  deleteUnitPrice(productPublicId: string, unitPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/unit-prices/${encodeURIComponent(unitPublicId)}`,
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  listPriceMovements(
    productPublicId: string,
    query: ProductPriceMovementsQuery,
  ): Observable<PagedResult<ProductPriceMovementDto>> {
    const params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    return this.http
      .get<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/price-movements`, { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizePagedProductPriceMovements(raw)),
      );
  }

  listUnitConversions(productPublicId: string): Observable<ProductUnitConversionDetailDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/unit-conversions`, {
        params: productSubResourceListParams(),
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizePagedProductUnitConversions(raw).items),
      );
  }

  createUnitConversion(
    productPublicId: string,
    body: ProductUnitConversionCreatePayload,
  ): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.productPath(productPublicId)}/unit-conversions`, {
        FromUnitPublicId: body.fromUnitPublicId,
        ToUnitPublicId: body.toUnitPublicId,
        Factor: body.factor,
        RelationType: body.relationType ?? 1,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing unit conversion id in response', null, null);
          }
          return id;
        }),
      );
  }

  updateUnitConversion(
    productPublicId: string,
    conversionPublicId: string,
    body: ProductUnitConversionCreatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/unit-conversions/${encodeURIComponent(conversionPublicId)}`,
        {
          FromUnitPublicId: body.fromUnitPublicId,
          ToUnitPublicId: body.toUnitPublicId,
          Factor: body.factor,
          RelationType: body.relationType ?? 1,
        },
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  deleteUnitConversion(productPublicId: string, conversionPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.productPath(productPublicId)}/unit-conversions/${encodeURIComponent(conversionPublicId)}`,
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (apiSucceeded(res)) {
      return;
    }
    throw new ApiBusinessError(
      res.message ?? 'Request failed',
      res.validationErrors,
      res.errors,
      res.code ?? null,
    );
  }
}
