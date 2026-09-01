import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { I18nService } from '../i18n/i18n.service';
import type { LocaleId } from '../i18n/locale.util';
import {
  formatPrintCellAmount,
  formatPrintTotalAmount,
  type PrintMoneyOptions,
} from '../currency/money-format.util';
import { mapTabularReportToDocument } from '../print-export/mappers/tabular-report.mapper';
import type { PrintColumnDefinition, PrintDocumentRequest } from '../print-export/models/print-document.model';
import { PrintExportFacade } from '../print-export/services/print-export-facade.service';
import { PrintService } from '../print-export/services/print.service';
import { finalizePrintPreview } from '../print-export/print-preview-finalize.util';
import {
  formatUtcLocalDate,
  formatUtcLocalTime,
} from '../i18n/format-utc-local.util';
import {
  buildPrintablePreviewHtml,
  printHtmlDocument,
} from '../print-export/print-preview-html.util';
import { PRINT_TEMPLATE_DEFAULTS } from '../print-export/print-template-defaults';
import type { PrintDocumentKind } from '../print-export/print-document-kinds';
import {
  SalesPrintBehavior,
  SalesPrinterType,
  type SalesPrinterTypeValue,
} from './sales-invoice.model';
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
    return this.settingsApi.loadEffectiveSettings().pipe(
      switchMap((settings) => {
        const effective = settings.effective;
        if (effective.printBehavior === SalesPrintBehavior.None) {
          return of(undefined);
        }

        const layout = this.resolveLayout(effective.printerType, options.layout);
        const copies = options.isDelivery
          ? effective.deliveryInvoicePrintCopies
          : effective.invoicePrintCopies;
        const printKind = this.resolvePrintKind(effective.printerType, layout);
        const isThermal = printKind.documentKind === 'thermal-receipt';

        return forkJoin({
          printDto: this.invoicesApi.getPrint(publicId, layout),
        }).pipe(
          switchMap(({ printDto }) => {
            const document = this.buildPrintDocument(printDto, printKind, isThermal);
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
      }),
    );
  }

  private resolveLayout(
    printerType: SalesPrinterTypeValue,
    explicitLayout?: string | null,
  ): string | null {
    if (explicitLayout?.trim()) {
      return explicitLayout.trim();
    }
    return printerType === SalesPrinterType.A4 ? 'a4' : 'receipt';
  }

  private resolvePrintKind(
    printerType: SalesPrinterTypeValue,
    layout?: string | null,
  ): { documentKind: PrintDocumentKind; templatePublicId: string | null } {
    const normalizedLayout = layout?.trim().toLowerCase();
    const useThermal =
      printerType !== SalesPrinterType.A4 &&
      (printerType === SalesPrinterType.Thermal || normalizedLayout === 'receipt');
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
    isThermal = printKind?.documentKind === 'thermal-receipt',
    moneyOptions?: PrintMoneyOptions,
  ): PrintDocumentRequest {
    const lang = this.i18n.lang() as LocaleId;
    const currencyCode = printDto.currencyCode ?? '';
    const fmtCell = (value: number) => formatPrintCellAmount(value, lang, moneyOptions);
    const fmtTotal = (value: number) => formatPrintTotalAmount(value, currencyCode, lang, moneyOptions);
    const branchName = (lang === 'en' ? printDto.branchNameEn : printDto.branchNameAr) || '—';
    const warehouseName = (lang === 'en' ? printDto.warehouseNameEn : printDto.warehouseNameAr) || '—';
    const customerName = (lang === 'en' ? printDto.customerNameEn : printDto.customerNameAr) || '—';
    const notes = (lang === 'en' ? printDto.notesEn : printDto.notesAr) || null;

    const filters = isThermal
      ? this.buildThermalHeaderFilters(printDto, lang)
      : this.buildA4HeaderFilters(printDto, lang, branchName, warehouseName, customerName);

    const hasSerials = (printDto.lines ?? []).some((l) => (l.serialNumbers?.length ?? 0) > 0);
    const columns = isThermal
      ? this.buildThermalColumns(hasSerials)
      : this.buildA4Columns(hasSerials);

    const lineProductName = (line: SalesInvoicePrintDto['lines'][number]): string =>
      lang === 'en' ? line.productNameEn : line.productNameAr;

    const totals = isThermal
      ? [
          {
            label: this.i18n.translate('salesInvoiceForm.netTotal'),
            value: fmtTotal(printDto.netTotal),
            emphasize: true,
          },
          {
            label: this.i18n.translate('salesInvoiceForm.paidAmount'),
            value: fmtTotal(printDto.paidAmount),
          },
          {
            label: this.i18n.translate('salesInvoiceForm.remainingAmount'),
            value: fmtTotal(printDto.remainingAmount),
          },
        ]
      : [
          {
            label: this.i18n.translate('salesInvoiceForm.netTotal'),
            value: fmtTotal(printDto.netTotal),
            emphasize: true,
          },
          {
            label: this.i18n.translate('salesInvoiceForm.paidAmount'),
            value: fmtTotal(printDto.paidAmount),
          },
          {
            label: this.i18n.translate('salesInvoiceForm.remainingAmount'),
            value: fmtTotal(printDto.remainingAmount),
          },
        ];

    return {
      ...mapTabularReportToDocument({
        title: this.i18n.translate('salesInvoiceDetail.printTitle'),
        subtitle: `#${printDto.documentNo}`,
        filters,
        columns,
        rows: (printDto.lines ?? []).map((line) => {
          const cells = isThermal
            ? [
                lineProductName(line),
                String(line.qty),
                fmtCell(line.unitPrice),
                fmtCell(line.netLineTotal),
              ]
            : [
                lineProductName(line),
                String(line.qty),
                fmtCell(line.unitPrice),
                fmtCell(line.discountAmount),
                fmtCell(line.taxAmount),
                fmtCell(line.netLineTotal),
              ];
          if (hasSerials) {
            cells.push((line.serialNumbers ?? []).join(', ') || '—');
          }
          return { cells };
        }),
        totals,
        locale: lang,
        documentKind: printKind?.documentKind ?? 'sales-invoice',
      }),
      notes,
      templatePublicId: printKind?.templatePublicId ?? null,
    };
  }

  private buildA4HeaderFilters(
    printDto: SalesInvoicePrintDto,
    lang: LocaleId,
    branchName: string,
    warehouseName: string,
    customerName: string,
  ): { label: string; value: string }[] {
    const createdBy =
      (lang === 'en'
        ? printDto.createdByNameEn || printDto.createdByNameAr
        : printDto.createdByNameAr || printDto.createdByNameEn) || '—';
    const filters: { label: string; value: string }[] = [
      { label: this.i18n.translate('salesInvoiceForm.customer'), value: customerName },
      { label: this.i18n.translate('salesInvoiceForm.createdBy'), value: createdBy },
      {
        label: this.i18n.translate('salesInvoiceForm.createdAt'),
        value: formatUtcLocalDate(printDto.createdAt, lang),
      },
      {
        label: this.i18n.translate('salesInvoiceForm.createdTime'),
        value: formatUtcLocalTime(printDto.createdAt, lang),
      },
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
    return filters;
  }

  private buildThermalHeaderFilters(
    printDto: SalesInvoicePrintDto,
    lang: LocaleId,
  ): { label: string; value: string }[] {
    const customerName = (lang === 'en' ? printDto.customerNameEn : printDto.customerNameAr) || '—';
    const createdBy =
      (lang === 'en'
        ? printDto.createdByNameEn || printDto.createdByNameAr
        : printDto.createdByNameAr || printDto.createdByNameEn) || '—';
    return [
      { label: this.i18n.translate('salesInvoiceForm.customer'), value: customerName },
      { label: this.i18n.translate('salesInvoiceForm.createdBy'), value: createdBy },
      {
        label: this.i18n.translate('salesInvoiceForm.createdAt'),
        value: formatUtcLocalDate(printDto.createdAt, lang),
      },
      {
        label: this.i18n.translate('salesInvoiceForm.createdTime'),
        value: formatUtcLocalTime(printDto.createdAt, lang),
      },
    ];
  }

  private buildA4Columns(hasSerials: boolean): PrintColumnDefinition[] {
    const columns: PrintColumnDefinition[] = [
      { key: 'product', header: this.i18n.translate('salesInvoiceForm.colProduct'), order: 0, visible: true },
      { key: 'qty', header: this.i18n.translate('salesInvoiceForm.colQty'), order: 1, visible: true, align: 'end' },
      {
        key: 'unitPrice',
        header: this.i18n.translate('salesInvoiceForm.colUnitPrice'),
        order: 2,
        visible: true,
        align: 'end',
      },
      {
        key: 'discount',
        header: this.i18n.translate('salesInvoiceForm.colDiscount'),
        order: 3,
        visible: true,
        align: 'end',
      },
      {
        key: 'tax',
        header: this.i18n.translate('salesInvoiceForm.colTax'),
        order: 4,
        visible: true,
        align: 'end',
      },
      {
        key: 'net',
        header: this.i18n.translate('salesInvoiceForm.colNet'),
        order: 5,
        visible: true,
        align: 'end',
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
    return columns;
  }

  private buildThermalColumns(hasSerials: boolean): PrintColumnDefinition[] {
    const columns: PrintColumnDefinition[] = [
      {
        key: 'product',
        header: this.i18n.translate('salesInvoiceForm.colProduct'),
        order: 0,
        visible: true,
        width: hasSerials ? 22 : 33,
        wrap: true,
      },
      {
        key: 'qty',
        header: this.i18n.translate('salesInvoiceForm.colQty'),
        order: 1,
        visible: true,
        align: 'end',
        width: 8,
        wrap: false,
      },
      {
        key: 'unitPrice',
        header: this.i18n.translate('salesInvoiceForm.colUnitPrice'),
        order: 2,
        visible: true,
        align: 'end',
        width: hasSerials ? 14 : 15,
        wrap: false,
      },
      {
        key: 'net',
        header: this.i18n.translate('salesInvoiceForm.colNet'),
        order: 3,
        visible: true,
        align: 'end',
        width: hasSerials ? 13 : 16,
        wrap: false,
      },
    ];
    if (hasSerials) {
      columns.push({
        key: 'serials',
        header: this.i18n.translate('salesInvoiceForm.colSerialNo'),
        order: 4,
        visible: true,
        width: 15,
        wrap: true,
      });
    }
    return columns;
  }
}
