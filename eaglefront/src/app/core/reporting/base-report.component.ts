import { inject } from '@angular/core';
import type { PrintDocumentRequest } from '../print-export/models/print-document.model';
import { PrintExportFacade } from '../print-export/services/print-export-facade.service';
import { I18nService } from '../i18n/i18n.service';
import { TemplateService } from '../print-export/services/template.service';
import { catchError, of, take } from 'rxjs';

/** Shared print/export helpers for list and report pages (plain class — not a directive). */
export abstract class BaseReportComponent {
  protected readonly printExport = inject(PrintExportFacade);
  protected readonly i18n = inject(I18nService);
  private readonly templateService = inject(TemplateService);

  private defaultTemplatePublicId: string | null = null;

  protected abstract readonly resourceCode: string;
  protected abstract get reportFileName(): string;
  /** Override to bind a document-specific print template (e.g. inventory-transfer). */
  protected readonly printDocumentKind: string | null = null;

  protected abstract buildPrintDocument(): PrintDocumentRequest;

  protected lang(): string {
    return this.i18n.lang();
  }

  protected printOptions() {
    return {
      resourceCode: this.resourceCode,
      fileName: this.reportFileName,
      templatePublicId: this.defaultTemplatePublicId,
      documentKind: this.printDocumentKind,
    };
  }

  protected ensureDefaultTemplate(): void {
    if (this.defaultTemplatePublicId) {
      return;
    }

    this.templateService
      .listTemplates()
      .pipe(
        take(1),
        catchError(() => of([])),
      )
      .subscribe((items) => {
        const kind = this.printDocumentKind;
        const defaultItem = kind
          ? items.find((t) => t.documentKind === kind && t.isDefault)
            ?? items.find((t) => t.documentKind === kind)
          : items.find((t) => t.documentKind === 'tabular' && t.isDefault)
            ?? items.find((t) => t.isDefault);
        this.defaultTemplatePublicId = defaultItem?.publicId ?? items[0]?.publicId ?? null;
      });
  }

  protected withPrintTemplate(document: PrintDocumentRequest): PrintDocumentRequest {
    return {
      ...document,
      templatePublicId: document.templatePublicId ?? this.defaultTemplatePublicId,
      documentKind: document.documentKind ?? this.printDocumentKind,
    };
  }

  protected exportPdf(): void {
    this.printExport.exportPdf(this.withPrintTemplate(this.buildPrintDocument()), this.printOptions());
  }

  protected exportExcel(): void {
    this.printExport.exportExcel(this.withPrintTemplate(this.buildPrintDocument()), this.printOptions());
  }

  protected exportCsv(): void {
    this.printExport.exportCsv(this.withPrintTemplate(this.buildPrintDocument()), this.printOptions());
  }

  protected printReport(): void {
    this.printExport.preview(this.withPrintTemplate(this.buildPrintDocument()), this.printOptions());
  }
}
