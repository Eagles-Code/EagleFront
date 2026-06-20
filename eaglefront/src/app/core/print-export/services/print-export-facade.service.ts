import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { I18nService } from '../../i18n/i18n.service';
import type { PrintDocumentRequest, PrintExportOptions } from '../models/print-document.model';
import {
  authCanExportCsv,
  authCanExportExcel,
  authCanExportPdf,
  authCanPrintReport,
} from '../print-export-permissions';
import { ExportService } from './export.service';
import { PrintService } from './print.service';
import { PrintPreviewDialogService } from '../components/print-preview-dialog/print-preview-dialog.service';
import {
  authHasSalesInvoiceCreatePermission,
  authHasSalesInvoicePrintPermission,
} from '../../sales/sales-invoice-permissions';

@Injectable({ providedIn: 'root' })
export class PrintExportFacade {
  private readonly printService = inject(PrintService);
  private readonly exportService = inject(ExportService);
  private readonly previewDialog = inject(PrintPreviewDialogService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);

  preview(document: PrintDocumentRequest, options: PrintExportOptions): void {
    if (!this.canOpenPreview(options.resourceCode)) {
      return;
    }

    const doc = this.withLocale(document, options);
    this.previewDialog.open(doc, {
      fileName: options.fileName,
      resourceCode: options.resourceCode,
      templatePublicId: options.templatePublicId,
    });
  }

  print(document: PrintDocumentRequest, options: PrintExportOptions): void {
    this.preview(document, options);
  }

  exportPdf(document: PrintDocumentRequest, options: PrintExportOptions): void {
    if (!authCanExportPdf(this.auth, options.resourceCode)) {
      return;
    }

    const doc = this.withLocale(document, options);
    this.exportService.exportPdf(doc, options.fileName).pipe(
      tap((blob) => this.downloadBlob(blob, `${options.fileName}.pdf`)),
    ).subscribe();
  }

  exportExcel(document: PrintDocumentRequest, options: PrintExportOptions): void {
    if (!authCanExportExcel(this.auth, options.resourceCode)) {
      return;
    }

    const doc = this.withLocale(document, options);
    this.exportService.exportExcel(doc, options.fileName).pipe(
      tap((blob) => this.downloadBlob(blob, `${options.fileName}.xlsx`)),
    ).subscribe();
  }

  exportCsv(document: PrintDocumentRequest, options: PrintExportOptions): void {
    if (!authCanExportCsv(this.auth, options.resourceCode)) {
      return;
    }

    const doc = this.withLocale(document, options);
    this.exportService.exportCsv(doc, options.fileName).pipe(
      tap((blob) => this.downloadBlob(blob, `${options.fileName}.csv`)),
    ).subscribe();
  }

  generatePreview(document: PrintDocumentRequest): Observable<import('../models/print-document.model').PrintPreviewResponse> {
    return this.printService.generatePreview(this.withLocale(document, { resourceCode: '', fileName: '' }));
  }

  private withLocale(
    document: PrintDocumentRequest,
    options: PrintExportOptions,
  ): PrintDocumentRequest {
    const locale = this.i18n.lang();
    return {
      ...document,
      locale,
      direction: document.direction ?? (locale === 'en' ? 'ltr' : 'rtl'),
      templatePublicId: options.templatePublicId ?? document.templatePublicId ?? null,
      documentKind: options.documentKind ?? document.documentKind ?? null,
    };
  }

  private canOpenPreview(resourceCode: string): boolean {
    if (authCanPrintReport(this.auth, resourceCode)) {
      return true;
    }

    if (resourceCode === 'sales.invoice') {
      return (
        authHasSalesInvoicePrintPermission(this.auth) ||
        authHasSalesInvoiceCreatePermission(this.auth)
      );
    }

    if (resourceCode === 'inventory.transfer') {
      const view = `${resourceCode}.view`;
      return this.auth.hasPermission(view) || this.auth.tokenHasPermission(view);
    }

    return false;
  }

  private downloadBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }
}
