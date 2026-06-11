import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../../api/unwrap-api-response';
import type { ApiResponse } from '../../models/api-response.model';
import type { PrintTemplateDefinition, PrintTemplateDetail, PrintTemplateListItem } from '../models/print-template.model';
import { normalizePrintTemplateDetail, normalizePrintTemplateListItem } from './print-export-api-normalize';

@Injectable({ providedIn: 'root' })
export class TemplateService {
  private readonly http = inject(HttpClient);
  private readonly base = 'print-templates';

  listTemplates(): Observable<PrintTemplateListItem[]> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(
      map((res) => extractApiList<unknown>(res).map((row) => normalizePrintTemplateListItem(row))),
    );
  }

  getTemplate(publicId: string): Observable<PrintTemplateDetail> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map((res) => normalizePrintTemplateDetail(unwrapApiResponse(res))),
    );
  }

  createTemplate(body: {
    name: string;
    code: string;
    documentKind?: string;
    definition?: PrintTemplateDefinition;
  }): Observable<PrintTemplateDetail> {
    return this.http.post<ApiResponse<unknown>>(this.base, body).pipe(
      map((res) => normalizePrintTemplateDetail(unwrapApiResponse(res))),
    );
  }

  updateTemplate(
    publicId: string,
    body: { name: string; code: string; documentKind?: string; definition: PrintTemplateDefinition },
  ): Observable<PrintTemplateDetail> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, body)
      .pipe(map((res) => normalizePrintTemplateDetail(unwrapApiResponse(res))));
  }

  deleteTemplate(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(() => undefined),
    );
  }

  setDefaultTemplate(publicId: string): Observable<PrintTemplateDetail> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/set-default`, {})
      .pipe(map((res) => normalizePrintTemplateDetail(unwrapApiResponse(res))));
  }
}
