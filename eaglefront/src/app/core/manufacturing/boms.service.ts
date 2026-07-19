import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  BomCostSimulationDetailDto,
  BomCostSimulationListItemDto,
  BomCostSimulationsListQuery,
  BomCostSimulatorResultDto,
  BomCreatePayload,
  BomDetailDto,
  BomLinePayload,
  BomListItemDto,
  BomRoutingOperationPayload,
  BomUpdatePayload,
  BomsListQuery,
  CalculateBomCostSimulatorPayload,
  ExplodedBomLineDto,
  ResolvedBomDto,
  SaveBomCostSimulationPayload,
} from './bom.model';
import type { BomRoutingNotePayload, BomRoutingSummaryDto } from './bom-routing.model';
import {
  extractCreatedPublicId,
  normalizeBomCostSimulatorResult,
  normalizeBomCostSimulationDetail,
  normalizeBomDetail,
  normalizeExplodedBomLines,
  normalizePagedBomCostSimulationResult,
  normalizePagedBomResult,
  normalizeResolvedBom,
} from './bom-dto-normalize';
import {
  normalizeBomRoutingPrintData,
  normalizeBomRoutingSummary,
} from './bom-routing-dto-normalize';

function toLineBody(line: BomLinePayload): Record<string, unknown> {
  return {
    ComponentProductPublicId: line.componentProductPublicId,
    ComponentVariantPublicId: line.componentVariantPublicId,
    Qty: line.qty,
    UnitPublicId: line.unitPublicId,
    ScrapPercentage: line.scrapPercentage,
    IsByProduct: line.isByProduct,
    CostSharePercentage: line.costSharePercentage,
    SortOrder: line.sortOrder,
  };
}

function toOperationBody(op: BomRoutingOperationPayload): Record<string, unknown> {
  return {
    SequenceNo: op.sequenceNo,
    WorkCenterPublicId: op.workCenterPublicId,
    NameAr: op.nameAr,
    NameEn: op.nameEn,
    SetupTimeMinutes: op.setupTimeMinutes,
    RunTimeMinutesPerUnit: op.runTimeMinutesPerUnit,
    Status: op.status,
  };
}

function toRoutingNoteBody(note: BomRoutingNotePayload): Record<string, unknown> {
  return {
    SortOrder: note.sortOrder,
    TextAr: note.textAr,
    TextEn: note.textEn,
    AccentKind: note.accentKind,
  };
}

function toCreateBody(p: BomCreatePayload): Record<string, unknown> {
  return {
    ProductPublicId: p.productPublicId,
    ProductVariantPublicId: p.productVariantPublicId,
    BomType: p.bomType,
    YieldQty: p.yieldQty,
    YieldUnitPublicId: p.yieldUnitPublicId,
    EffectiveFrom: p.effectiveFrom,
    EffectiveTo: p.effectiveTo,
    IsActive: p.isActive,
    Lines: p.lines.map(toLineBody),
    Operations: p.operations.map(toOperationBody),
  };
}

function toUpdateBody(p: BomUpdatePayload): Record<string, unknown> {
  return {
    YieldQty: p.yieldQty,
    YieldUnitPublicId: p.yieldUnitPublicId,
    EffectiveFrom: p.effectiveFrom,
    EffectiveTo: p.effectiveTo,
    IsActive: p.isActive,
    Lines: p.lines.map(toLineBody),
    Operations: p.operations.map(toOperationBody),
  };
}

@Injectable({ providedIn: 'root' })
export class BomsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'manufacturing/boms';
  private readonly reportsBase = 'manufacturing/reports';

  listPaged(query: BomsListQuery): Observable<PagedResult<BomListItemDto>> {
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
    if (query.productPublicId?.trim()) {
      params = params.set('ProductPublicId', query.productPublicId.trim());
    }
    if (query.status !== undefined && query.status !== null) {
      params = params.set('Status', String(query.status));
    }
    if (query.bomType !== undefined && query.bomType !== null) {
      params = params.set('BomType', String(query.bomType));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedBomResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<BomDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeBomDetail(raw)),
    );
  }

  create(body: BomCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing BOM id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: BomUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  approve(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/approve`, {})
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  obsolete(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/obsolete`, {})
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  resolve(
    productPublicId: string,
    options?: {
      productVariantPublicId?: string | null;
      asOfDate?: string | null;
      bomType?: number;
    },
  ): Observable<ResolvedBomDto> {
    let params = new HttpParams().set('ProductPublicId', productPublicId.trim());
    if (options?.productVariantPublicId?.trim()) {
      params = params.set('ProductVariantPublicId', options.productVariantPublicId.trim());
    }
    if (options?.asOfDate?.trim()) {
      params = params.set('AsOfDate', options.asOfDate.trim());
    }
    if (options?.bomType !== undefined && options.bomType !== null) {
      params = params.set('BomType', String(options.bomType));
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/resolve`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeResolvedBom(raw)),
    );
  }

  explodePreview(publicId: string, quantity: number, asOfDate?: string | null): Observable<ExplodedBomLineDto[]> {
    let params = new HttpParams().set('quantity', String(quantity));
    if (asOfDate?.trim()) {
      params = params.set('asOfDate', asOfDate.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/explode-preview`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeExplodedBomLines(raw)));
  }

  getCostSimulator(
    bomPublicId: string,
    quantity: number,
    options?: { asOfDate?: string | null; branchPublicId?: string | null },
  ): Observable<BomCostSimulatorResultDto> {
    let params = new HttpParams()
      .set('bomPublicId', bomPublicId)
      .set('quantity', String(quantity));
    if (options?.asOfDate?.trim()) {
      params = params.set('asOfDate', options.asOfDate.trim());
    }
    if (options?.branchPublicId?.trim()) {
      params = params.set('branchPublicId', options.branchPublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>(`${this.reportsBase}/bom-cost-simulator`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeBomCostSimulatorResult(raw)),
    );
  }

  calculateCostSimulator(body: CalculateBomCostSimulatorPayload): Observable<BomCostSimulatorResultDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.reportsBase}/bom-cost-simulator/calculate`, {
        BomPublicId: body.bomPublicId,
        Quantity: body.quantity,
        AsOfDate: body.asOfDate ?? null,
        BranchPublicId: body.branchPublicId ?? null,
        MaterialUnitCostOverrides: body.materialUnitCostOverrides?.map((x) => ({
          ComponentProductPublicId: x.componentProductPublicId,
          UnitCost: x.unitCost,
        })),
        WorkCenterRateOverrides: body.workCenterRateOverrides?.map((x) => ({
          WorkCenterPublicId: x.workCenterPublicId,
          HourlyLaborRate: x.hourlyLaborRate,
          HourlyOverheadRate: x.hourlyOverheadRate,
        })),
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeBomCostSimulatorResult(raw)));
  }

  saveCostSimulation(body: SaveBomCostSimulationPayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.reportsBase}/bom-cost-simulations`, {
        BranchPublicId: body.branchPublicId,
        BomPublicId: body.bomPublicId,
        Quantity: body.quantity,
        AsOfDate: body.asOfDate ?? null,
        Name: body.name ?? null,
        Snapshot: body.snapshot,
        OverridesJson: body.overridesJson ?? null,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing simulation id in response', null, null);
          }
          return id;
        }),
      );
  }

  listCostSimulations(query: BomCostSimulationsListQuery): Observable<PagedResult<BomCostSimulationListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber ?? 1))
      .set('PageSize', String(query.pageSize ?? 20));
    if (query.branchPublicId?.trim()) {
      params = params.set('BranchPublicId', query.branchPublicId.trim());
    }
    if (query.bomPublicId?.trim()) {
      params = params.set('BomPublicId', query.bomPublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>(`${this.reportsBase}/bom-cost-simulations`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedBomCostSimulationResult(raw)),
    );
  }

  getCostSimulation(publicId: string): Observable<BomCostSimulationDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.reportsBase}/bom-cost-simulations/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeBomCostSimulationDetail(raw)));
  }

  getRoutingSummary(publicId: string): Observable<BomRoutingSummaryDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/routing`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeBomRoutingSummary(raw)));
  }

  getRoutingPrintData(publicId: string): Observable<ReturnType<typeof normalizeBomRoutingPrintData>> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/routing/print-data`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeBomRoutingPrintData(raw)));
  }

  updateRoutingNotes(publicId: string, notes: BomRoutingNotePayload[]): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/routing-notes`, {
        Notes: notes.map(toRoutingNoteBody),
      })
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  uploadRoutingDiagram(publicId: string, file: File): Observable<void> {
    const form = new FormData();
    form.append('File', file, file.name);
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/routing-diagram`, form)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  deleteRoutingDiagram(publicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(publicId)}/routing-diagram/${encodeURIComponent(attachmentPublicId)}`,
      )
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  downloadRoutingDiagramBlob(publicId: string, attachmentPublicId: string): Observable<Blob> {
    return this.http.get(
      `${this.base}/${encodeURIComponent(publicId)}/routing-diagram/${encodeURIComponent(attachmentPublicId)}`,
      { responseType: 'blob' },
    );
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
