import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import type { PrintDocumentRequest, PrintExportFormat } from '../models/print-document.model';
import { toApiPrintDocument } from './print-export-api-normalize';

@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly http = inject(HttpClient);

  exportPdf(document: PrintDocumentRequest, fileName: string): Observable<Blob> {
    return this.export(document, 'pdf', fileName);
  }

  exportExcel(document: PrintDocumentRequest, fileName: string): Observable<Blob> {
    return this.export(document, 'excel', fileName);
  }

  exportCsv(document: PrintDocumentRequest, fileName: string): Observable<Blob> {
    return this.export(document, 'csv', fileName);
  }

  private export(
    document: PrintDocumentRequest,
    format: PrintExportFormat,
    fileName: string,
  ): Observable<Blob> {
    // Numeric enum values for API binding (PrintExportFormat: Pdf=0, Excel=1, Csv=2).
    const formatMap = { pdf: 0, excel: 1, csv: 2 } as const;
    return this.http
      .post(
        'print-export/export',
        {
          document: toApiPrintDocument(document),
          format: formatMap[format],
          fileName,
        },
        { responseType: 'blob' },
      )
      .pipe(map((blob) => blob));
  }
}
