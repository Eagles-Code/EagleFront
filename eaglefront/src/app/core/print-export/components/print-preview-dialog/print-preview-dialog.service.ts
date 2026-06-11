import { Injectable, signal } from '@angular/core';
import type { PrintDocumentRequest, PrintPreviewResponse } from '../../models/print-document.model';

export interface PrintPreviewOpenOptions {
  fileName: string;
  resourceCode: string;
  templatePublicId?: string | null;
}

export interface PrintPreviewState {
  open: boolean;
  fileName: string;
  resourceCode: string;
  templatePublicId: string | null;
  document: PrintDocumentRequest | null;
  preview: PrintPreviewResponse | null;
  loading: boolean;
  error: string | null;
  zoom: number;
  pageIndex: number;
}

@Injectable({ providedIn: 'root' })
export class PrintPreviewDialogService {
  private readonly stateSignal = signal<PrintPreviewState>(this.initialState());

  readonly state = this.stateSignal.asReadonly();

  open(document: PrintDocumentRequest, options: PrintPreviewOpenOptions): void {
    this.stateSignal.set({
      open: true,
      fileName: options.fileName,
      resourceCode: options.resourceCode,
      templatePublicId: options.templatePublicId ?? null,
      document,
      preview: null,
      loading: true,
      error: null,
      zoom: 1,
      pageIndex: 0,
    });
  }

  close(): void {
    this.stateSignal.set(this.initialState());
  }

  setPreview(preview: PrintPreviewResponse | null, error: string | null = null): void {
    this.stateSignal.update((s) => ({
      ...s,
      preview,
      loading: false,
      error,
      pageIndex: 0,
    }));
  }

  setLoading(loading: boolean): void {
    this.stateSignal.update((s) => ({ ...s, loading }));
  }

  setZoom(zoom: number): void {
    this.stateSignal.update((s) => ({ ...s, zoom: Math.min(2, Math.max(0.5, zoom)) }));
  }

  setPageIndex(pageIndex: number): void {
    this.stateSignal.update((s) => {
      const max = Math.max(0, (s.preview?.pageCount ?? 1) - 1);
      return { ...s, pageIndex: Math.min(max, Math.max(0, pageIndex)) };
    });
  }

  private initialState(): PrintPreviewState {
    return {
      open: false,
      fileName: 'report',
      resourceCode: '',
      templatePublicId: null,
      document: null,
      preview: null,
      loading: false,
      error: null,
      zoom: 1,
      pageIndex: 0,
    };
  }
}
