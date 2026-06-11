import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../../api/unwrap-api-response';
import type { ApiResponse } from '../../models/api-response.model';
import type { PrintDocumentRequest, PrintPreviewResponse } from '../models/print-document.model';
import { normalizePrintPreviewResponse, toApiPrintDocument } from './print-export-api-normalize';

@Injectable({ providedIn: 'root' })
export class PrintService {
  private readonly http = inject(HttpClient);

  generatePreview(document: PrintDocumentRequest): Observable<PrintPreviewResponse> {
    return this.http
      .post<ApiResponse<unknown>>('print-export/preview', toApiPrintDocument(document))
      .pipe(map((res) => normalizePrintPreviewResponse(unwrapApiResponse(res))));
  }

  generateDocument(document: PrintDocumentRequest): Observable<PrintPreviewResponse> {
    return this.generatePreview(document);
  }
}
