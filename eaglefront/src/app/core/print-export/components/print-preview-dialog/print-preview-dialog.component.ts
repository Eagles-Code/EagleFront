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
import { paginatePrintPreviewLayout } from '../../print-preview-dynamic-paginator';
import {
  buildPrintablePreviewHtml,
  printHtmlDocument,
  rewritePrintPreviewAssetUrls,
} from '../../print-preview-html.util';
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

      this.printService
        .generatePreview(s.document)
        .pipe(
          finalize(() => this.dialog.setLoading(false)),
          catchError(() => {
            this.dialog.setPreview(null, this.i18n.translate('printExport.previewError'));
            return of(null);
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((rawPreview) => {
          if (!rawPreview) {
            return;
          }

          const preview =
            rawPreview.pages.length > 0
              ? rawPreview
              : rawPreview.layout
                ? paginatePrintPreviewLayout(rawPreview.layout)
                : rawPreview;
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
    return this.i18n.lang() !== 'en';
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
      .exportPdf(s.document, s.fileName)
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

  private updatePageHtml(): void {
    const s = this.state();
    const page = s.preview?.pages[s.pageIndex];
    if (!page?.html) {
      this.pageHtml.set(null);
      return;
    }

    const html = rewritePrintPreviewAssetUrls(page.html);
    const wrapped = `<div class="print-preview-doc" dir="${s.preview?.direction ?? 'ltr'}">${html}</div>`;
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
