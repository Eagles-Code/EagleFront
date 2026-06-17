import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { I18nService } from '../i18n/i18n.service';
import type { LocaleId } from '../i18n/locale.util';
import { mapTabularReportToDocument } from '../print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../print-export/models/print-document.model';
import { PrintExportFacade } from '../print-export/services/print-export-facade.service';
import { PrintService } from '../print-export/services/print.service';
import { finalizePrintPreview } from '../print-export/print-preview-finalize.util';
import {
  buildPrintablePreviewHtml,
  printHtmlDocument,
} from '../print-export/print-preview-html.util';
import { PRINT_TEMPLATE_DEFAULTS } from '../print-export/print-template-defaults';
import type { PrintDocumentKind } from '../print-export/print-document-kinds';
import { SalesPrintBehavior, SalesPrinterType } from './sales-invoice.model';
import type { SalesInvoicePrintDto } from './sales-invoice.model';
import { SalesInvoicesService } from './sales-invoices.service';
import { SalesSettingsService } from './sales-settings.service';

export interface SalesInvoicePrintOptions {
  isDelivery?: boolean;
  layout?: string | null;
  fileName?: string | null;
}

@Injectable({ providedIn: 'root' })
export class SalesPrintService {
  private readonly invoicesApi = inject(SalesInvoicesService);
  private readonly settingsApi = inject(SalesSettingsService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly printService = inject(PrintService);
  private readonly i18n = inject(I18nService);

  printInvoice(publicId: string, options: SalesInvoicePrintOptions = {}): Observable<void> {
    return forkJoin({
      settings: this.settingsApi.loadEffectiveSettings(),
      printDto: this.invoicesApi.getPrint(publicId, options.layout),
    }).pipe(
      switchMap(({ settings, printDto }) => {
        const effective = settings.effective;
        if (effective.printBehavior === SalesPrintBehavior.None) {
          return of(undefined);
        }

        const copies = options.isDelivery
          ? effective.deliveryInvoicePrintCopies
          : effective.invoicePrintCopies;
        const printKind = this.resolvePrintKind(effective.printerType, options.layout);
        const document = this.buildPrintDocument(printDto, printKind);
        const fileName = options.fileName?.trim() || printDto.documentNo || 'sales-invoice';
        const exportOptions = {
          resourceCode: 'sales.invoice',
          fileName,
          documentKind: printKind.documentKind,
          templatePublicId: printKind.templatePublicId,
        };

        if (effective.printBehavior === SalesPrintBehavior.Preview) {
          this.printExport.preview(document, exportOptions);
          return of(undefined);
        }

        return this.printService.generatePreview(document).pipe(
          map((rawPreview) => finalizePrintPreview(rawPreview, document, rawPreview.layoutRaw ?? null)),
          tap((preview) => {
            const html = buildPrintablePreviewHtml(preview, fileName);
            for (let i = 0; i < copies; i += 1) {
              printHtmlDocument(html);
            }
          }),
          map(() => undefined),
          catchError(() => of(undefined)),
        );
      }),
    );
  }

  private resolvePrintKind(
    printerType: string | null | undefined,
    layout?: string | null,
  ): { documentKind: PrintDocumentKind; templatePublicId: string | null } {
    const useThermal =
      printerType === SalesPrinterType.Thermal || layout?.trim().toLowerCase() === 'receipt';
    if (useThermal) {
      return {
        documentKind: 'thermal-receipt',
        templatePublicId: PRINT_TEMPLATE_DEFAULTS.thermalReceipt80,
      };
    }
    return { documentKind: 'sales-invoice', templatePublicId: null };
  }

  buildPrintDocument(
    printDto: SalesInvoicePrintDto,
    printKind?: { documentKind: PrintDocumentKind; templatePublicId: string | null },
  ): PrintDocumentRequest {
    const lang = this.i18n.lang() as LocaleId;
    const branchName = (lang === 'en' ? printDto.branchNameEn : printDto.branchNameAr) || '—';
    const warehouseName = (lang === 'en' ? printDto.warehouseNameEn : printDto.warehouseNameAr) || '—';
    const customerName = (lang === 'en' ? printDto.customerNameEn : printDto.customerNameAr) || '—';
    const notes = (lang === 'en' ? printDto.notesEn : printDto.notesAr) || null;

    const filters: { label: string; value: string }[] = [
      { label: this.i18n.translate('salesInvoiceForm.customer'), value: customerName },
      { label: this.i18n.translate('salesInvoiceForm.invoiceDate'), value: printDto.invoiceDate },
      { label: this.i18n.translate('salesInvoiceForm.branch'), value: branchName },
      { label: this.i18n.translate('salesInvoiceForm.warehouse'), value: warehouseName },
      { label: this.i18n.translate('salesInvoiceForm.currency'), value: printDto.currencyCode ?? '—' },
    ];

    if (printDto.dueDate) {
      filters.push({
        label: this.i18n.translate('salesInvoiceForm.dueDate'),
        value: printDto.dueDate,
      });
    }

    const hasSerials = (printDto.lines ?? []).some((l) => (l.serialNumbers?.length ?? 0) > 0);
    const columns = [
      { key: 'product', header: this.i18n.translate('salesInvoiceForm.colProduct'), order: 0, visible: true },
      { key: 'qty', header: this.i18n.translate('salesInvoiceForm.colQty'), order: 1, visible: true, align: 'end' as const },
      {
        key: 'unitPrice',
        header: this.i18n.translate('salesInvoiceForm.colUnitPrice'),
        order: 2,
        visible: true,
        align: 'end' as const,
      },
      {
        key: 'discount',
        header: this.i18n.translate('salesInvoiceForm.colDiscount'),
        order: 3,
        visible: true,
        align: 'end' as const,
      },
      {
        key: 'tax',
        header: this.i18n.translate('salesInvoiceForm.colTax'),
        order: 4,
        visible: true,
        align: 'end' as const,
      },
      {
        key: 'net',
        header: this.i18n.translate('salesInvoiceForm.colNet'),
        order: 5,
        visible: true,
        align: 'end' as const,
      },
    ];

    if (hasSerials) {
      columns.push({
        key: 'serials',
        header: this.i18n.translate('salesInvoiceForm.colSerialNo'),
        order: 6,
        visible: true,
      });
    }

    const lineProductName = (line: SalesInvoicePrintDto['lines'][number]): string =>
      lang === 'en' ? line.productNameEn : line.productNameAr;

    return {
      ...mapTabularReportToDocument({
        title: this.i18n.translate('salesInvoiceDetail.printTitle'),
        subtitle: `#${printDto.documentNo}`,
        filters,
        columns,
        rows: (printDto.lines ?? []).map((line) => {
          const cells = [
            lineProductName(line),
            String(line.qty),
            line.unitPrice.toFixed(2),
            line.discountAmount.toFixed(2),
            line.taxAmount.toFixed(2),
            line.netLineTotal.toFixed(2),
          ];
          if (hasSerials) {
            cells.push((line.serialNumbers ?? []).join(', ') || '—');
          }
          return { cells };
        }),
        totals: [
          {
            label: this.i18n.translate('salesInvoiceForm.netTotal'),
            value: `${printDto.netTotal.toFixed(2)} ${printDto.currencyCode ?? ''}`.trim(),
            emphasize: true,
          },
          {
            label: this.i18n.translate('salesInvoiceForm.paidAmount'),
            value: `${printDto.paidAmount.toFixed(2)} ${printDto.currencyCode ?? ''}`.trim(),
          },
          {
            label: this.i18n.translate('salesInvoiceForm.remainingAmount'),
            value: `${printDto.remainingAmount.toFixed(2)} ${printDto.currencyCode ?? ''}`.trim(),
          },
        ],
        locale: lang,
        documentKind: printKind?.documentKind ?? 'sales-invoice',
      }),
      notes,
      templatePublicId: printKind?.templatePublicId ?? null,
    };
  }
}
