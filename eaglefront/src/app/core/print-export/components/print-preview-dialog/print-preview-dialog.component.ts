import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { I18nService } from '../../../i18n/i18n.service';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { authCanPrintInventoryTransfer } from '../../../inventory/inventory-transfer-permissions';
import {
  authCanExportPdf,
  authCanPrintReport,
} from '../../print-export-permissions';
import { finalizePrintPreview } from '../../print-preview-finalize.util';
import {
  buildPrintablePreviewHtml,
  printHtmlDocument,
} from '../../print-preview-html.util';
import {
  A4_PRINT_DIMENSIONS,
  resolvePrintPreviewPageDimensions,
  type PrintPageDimensions,
} from '../../print-page-dimensions.util';
import { ExportService } from '../../services/export.service';
import { PrintService } from '../../services/print.service';
import { PrintPreviewDialogService } from './print-preview-dialog.service';

@Component({
  selector: 'app-print-preview-dialog',
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './print-preview-dialog.component.html',
  styleUrl: './print-preview-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrintPreviewDialogComponent {
  private readonly dialog = inject(PrintPreviewDialogService);
  private readonly printService = inject(PrintService);
  private readonly exportService = inject(ExportService);
  private readonly auth = inject(AuthService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly state = this.dialog.state;
  protected readonly pageHtml = signal<SafeHtml | null>(null);
  protected readonly pageDimensions = signal<PrintPageDimensions>(A4_PRINT_DIMENSIONS);
  protected readonly exportBusy = signal(false);
  protected readonly actionError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const s = this.state();
      if (!s.open || !s.document) {
        this.pageHtml.set(null);
        return;
      }

      if (s.preview) {
        this.updatePageHtml();
        return;
      }

      if (!s.loading) {
        return;
      }

      const document = s.document;
      this.printService
        .generatePreview(this.printRequestDocument(document, s.templatePublicId))
        .pipe(
          finalize(() => this.dialog.setLoading(false)),
          catchError(() => {
            this.dialog.setPreview(null, this.i18n.translate('printExport.previewError'));
            return of(null);
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((rawPreview) => {
          if (!rawPreview || !s.document) {
            return;
          }

          const preview = finalizePrintPreview(
            rawPreview,
            s.document,
            rawPreview.layoutRaw ?? null,
          );

          this.dialog.setPreview(preview);
          this.updatePageHtml();
        });
    });
  }

  protected canExportPdf(): boolean {
    const code = this.state().resourceCode;
    return code ? authCanExportPdf(this.auth, code) : false;
  }

  protected canPrint(): boolean {
    const code = this.state().resourceCode;
    if (!code) {
      return false;
    }
    if (code === 'inventory.transfer') {
      return authCanPrintInventoryTransfer(this.auth);
    }
    return authCanPrintReport(this.auth, code);
  }

  protected isRtl(): boolean {
    return (this.state().preview?.direction ?? this.state().document?.direction ?? 'ltr') === 'rtl';
  }

  protected close(): void {
    this.dialog.close();
    this.actionError.set(null);
  }

  protected zoomIn(): void {
    this.dialog.setZoom(this.state().zoom + 0.1);
  }

  protected zoomOut(): void {
    this.dialog.setZoom(this.state().zoom - 0.1);
  }

  protected prevPage(): void {
    this.dialog.setPageIndex(this.state().pageIndex - 1);
    this.updatePageHtml();
  }

  protected nextPage(): void {
    this.dialog.setPageIndex(this.state().pageIndex + 1);
    this.updatePageHtml();
  }

  protected downloadPdf(): void {
    const s = this.state();
    if (!s.document || this.exportBusy()) {
      return;
    }

    if (!this.canExportPdf()) {
      this.actionError.set(this.i18n.translate('printExport.exportForbidden'));
      return;
    }

    this.actionError.set(null);
    this.exportBusy.set(true);

    this.exportService
      .exportPdf(this.printRequestDocument(s.document, s.templatePublicId), s.fileName)
      .pipe(
        catchError((err) => {
          this.actionError.set(this.formatExportError(err));
          return of(null);
        }),
        finalize(() => this.exportBusy.set(false)),
      )
      .subscribe((blob) => {
        if (blob) {
          this.downloadBlob(blob, `${s.fileName}.pdf`);
        }
      });
  }

  protected printPreview(): void {
    const s = this.state();
    if (!s.preview?.pages.length) {
      return;
    }

    if (!this.canPrint()) {
      this.actionError.set(this.i18n.translate('printExport.printForbidden'));
      return;
    }

    this.actionError.set(null);
    const html = buildPrintablePreviewHtml(s.preview, s.fileName);
    printHtmlDocument(html);
  }

  private printRequestDocument(
    document: import('../../models/print-document.model').PrintDocumentRequest,
    templatePublicId: string | null,
  ) {
    return {
      ...document,
      templatePublicId: templatePublicId ?? document.templatePublicId ?? null,
    };
  }

  private updatePageHtml(): void {
    const s = this.state();
    const preview = s.preview;
    if (preview) {
      this.pageDimensions.set(resolvePrintPreviewPageDimensions(preview));
    } else {
      this.pageDimensions.set(A4_PRINT_DIMENSIONS);
    }

    const page = preview?.pages[s.pageIndex];
    if (!page?.html) {
      this.pageHtml.set(null);
      return;
    }

    const html = page.html;
    const dir = preview?.direction ?? s.document?.direction ?? 'ltr';
    const dims = this.pageDimensions();
    const thermalClass = dims.isThermal ? ' print-preview-doc--thermal' : '';
    const wrapped = `<div class="print-preview-doc${thermalClass}" dir="${dir}" style="--pp-page-width:${dims.widthMm}mm;--pp-page-min-height:${dims.isThermal ? 'auto' : dims.heightMm + 'mm'}">${html}</div>`;
    this.pageHtml.set(this.sanitizer.bypassSecurityTrustHtml(wrapped));
  }

  private formatExportError(err: unknown): string {
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('printExport.exportForbidden');
    }
    return this.i18n.translate('printExport.exportError');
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
