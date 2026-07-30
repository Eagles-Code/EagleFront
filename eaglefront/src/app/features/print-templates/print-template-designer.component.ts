import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, effect } from '@angular/core';
import { toastPermissionWarning } from '../../core/ui/toast-feedback.util';
import { ToastService } from '../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { createToastErrorSignal } from '../../core/ui/transient-message.util';
import {
  authCanCreatePrintTemplates,
  authCanEditPrintTemplates,
  printTemplateCreatePermission,
  printTemplateEditPermission,
} from '../../core/print-export/print-export-permissions';
import {
  PRINT_DOCUMENT_KINDS,
  PRINT_DOCUMENT_KIND_I18N,
  isPrintDocumentKind,
  type PrintDocumentKind,
} from '../../core/print-export/print-document-kinds';
import type { PrintLayoutBlock, PrintTemplateDefinition } from '../../core/print-export/models/print-template.model';
import { TemplateService } from '../../core/print-export/services/template.service';

const DEFAULT_DEFINITION: PrintTemplateDefinition = {
  page: { size: 'A4', marginMm: 12, marginTopMm: 4 },
  blocks: [
    { id: 'logo', type: 'Logo', zone: 'header', order: 1, enabled: true },
    { id: 'company', type: 'CompanyName', zone: 'header', order: 2, enabled: true },
    { id: 'title', type: 'Title', zone: 'header', order: 3, enabled: true },
    { id: 'table', type: 'Table', zone: 'body', order: 4, enabled: true },
    { id: 'footer', type: 'FooterContact', zone: 'footer', order: 5, enabled: true },
    { id: 'page', type: 'PageNumber', zone: 'footer', order: 6, enabled: true },
  ],
  header: {
    showLogo: true,
    showCompanyName: true,
    showTitle: true,
    showDate: true,
    showFilters: true,
    logoMaxHeightMm: 18,
    companyAlign: 'end',
    showPrintedBy: true,
    showBranch: true,
  },
  footer: {
    showAddress: true,
    showPhone: true,
    showEmail: true,
    showWebsite: true,
    showPageNumber: true,
    showConfidentialityNotice: false,
    confidentialityText: null,
  },
  table: {
    fontSizePt: 9,
    rowHeightPt: 18,
    borders: true,
    alternateRows: true,
    headerRepeat: true,
  },
};

@Component({
  selector: 'app-print-template-designer',
  imports: [ReactiveFormsModule, DragDropModule, RouterLink, TranslatePipe],
  templateUrl: './print-template-designer.component.html',
  styleUrl: './print-template-designer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrintTemplateDesignerComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly templateApi = inject(TemplateService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly isNew = signal(false);
  protected readonly definition = signal<PrintTemplateDefinition>(DEFAULT_DEFINITION);
  protected readonly documentKind = signal<PrintDocumentKind>('tabular');
  protected readonly documentKindOptions = PRINT_DOCUMENT_KINDS;

  protected readonly metaForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    code: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      if (this.needsReloginToSave()) {
        toastPermissionWarning(this.toast, this.i18n.translate('printTemplates.staleSessionRelogin'), 'print-template-designer-perm-0');
      }
    });

    const publicId = this.route.snapshot.paramMap.get('publicId');
    if (!publicId || publicId === 'new') {
      this.isNew.set(true);
      this.loading.set(false);
      return;
    }

    this.templateApi
      .getTemplate(publicId)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (detail) => {
          this.metaForm.patchValue({ name: detail.name, code: detail.code });
          this.definition.set(detail.definition);
          if (isPrintDocumentKind(detail.documentKind)) {
            this.documentKind.set(detail.documentKind);
          }
        },
        error: () => void this.router.navigateByUrl('/app/print-templates'),
      });
  }

  protected canSave(): boolean {
    return this.isNew() ? authCanCreatePrintTemplates(this.auth) : authCanEditPrintTemplates(this.auth);
  }

  protected needsReloginToSave(): boolean {
    const permission = this.isNew()
      ? printTemplateCreatePermission()
      : printTemplateEditPermission();
    return this.auth.needsReloginForApiPermission(permission);
  }

  protected kindLabel(kind: PrintDocumentKind): string {
    return this.i18n.translate(PRINT_DOCUMENT_KIND_I18N[kind]);
  }

  protected onDocumentKindChange(value: string): void {
    if (isPrintDocumentKind(value)) {
      this.documentKind.set(value);
    }
  }

  protected blockLabel(type: string): string {
    const keyMap: Record<string, string> = {
      Logo: 'printTemplates.blockLogo',
      CompanyName: 'printTemplates.blockCompanyName',
      Title: 'printTemplates.blockTitle',
      Date: 'printTemplates.blockDate',
      Filters: 'printTemplates.blockFilters',
      SummaryCards: 'printTemplates.blockSummary',
      Table: 'printTemplates.blockTable',
      Totals: 'printTemplates.blockTotals',
      Signature: 'printTemplates.blockSignature',
      Notes: 'printTemplates.blockNotes',
      FooterContact: 'printTemplates.blockFooterContact',
      PageNumber: 'printTemplates.blockPageNumber',
    };
    const key = keyMap[type];
    return key ? this.i18n.translate(key) : type;
  }

  protected blocks(zone: 'header' | 'body' | 'footer'): PrintLayoutBlock[] {
    return [...this.definition().blocks]
      .filter((b) => b.zone === zone)
      .sort((a, b) => a.order - b.order);
  }

  protected drop(zone: 'header' | 'body' | 'footer', event: CdkDragDrop<PrintLayoutBlock[]>): void {
    const blocks = this.blocks(zone);
    moveItemInArray(blocks, event.previousIndex, event.currentIndex);
    const updated = this.definition().blocks.map((b) => {
      if (b.zone !== zone) {
        return b;
      }
      const idx = blocks.findIndex((x) => x.id === b.id);
      return { ...b, order: idx + 1 };
    });
    this.definition.set({ ...this.definition(), blocks: updated });
  }

  protected toggleHeader(key: keyof PrintTemplateDefinition['header'], checked: boolean): void {
    this.definition.set({
      ...this.definition(),
      header: { ...this.definition().header, [key]: checked },
    });
  }

  protected toggleFooter(
    key: keyof PrintTemplateDefinition['footer'],
    value: boolean | string,
  ): void {
    this.definition.set({
      ...this.definition(),
      footer: { ...this.definition().footer, [key]: value },
    });
  }

  protected updateMarginTop(value: number): void {
    const marginTopMm = Number.isFinite(value) && value >= 0 ? value : 4;
    this.definition.set({
      ...this.definition(),
      page: { ...this.definition().page, marginTopMm },
    });
  }

  protected updateLogoMaxHeight(value: number): void {
    const height = Number.isFinite(value) && value > 0 ? value : 18;
    this.definition.set({
      ...this.definition(),
      header: { ...this.definition().header, logoMaxHeightMm: height },
    });
  }

  protected updateTableNumber(key: 'fontSizePt' | 'rowHeightPt', value: number): void {
    this.definition.set({
      ...this.definition(),
      table: { ...this.definition().table, [key]: value },
    });
  }

  protected toggleTable(key: 'borders' | 'alternateRows' | 'headerRepeat', checked: boolean): void {
    this.definition.set({
      ...this.definition(),
      table: { ...this.definition().table, [key]: checked },
    });
  }

  protected save(): void {
    if (!this.canSave() || this.metaForm.invalid) {
      return;
    }

    if (this.needsReloginToSave()) {
      this.error.set(this.i18n.translate('printTemplates.staleSessionRelogin'));
      return;
    }

    const { name, code } = this.metaForm.getRawValue();
    const definition = this.definition();
    this.saving.set(true);
    const publicId = this.route.snapshot.paramMap.get('publicId');
    const kind = this.documentKind();
    const req$ =
      this.isNew() || !publicId || publicId === 'new'
        ? this.templateApi.createTemplate({ name, code, documentKind: kind, definition })
        : this.templateApi.updateTemplate(publicId, { name, code, documentKind: kind, definition });

    req$
      .pipe(
        finalize(() => this.saving.set(false)),
        catchError((err) => {
          this.error.set(this.formatSaveError(err));
          return of(null);
        }),
      )
      .subscribe((detail) => {
        if (detail) {
          void this.router.navigate(['/app/print-templates', detail.publicId, 'design']);
        }
      });
  }

  private formatSaveError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        const permission = this.isNew()
          ? printTemplateCreatePermission()
          : printTemplateEditPermission();
        if (this.auth.needsReloginForApiPermission(permission)) {
          return this.i18n.translate('printTemplates.staleSessionRelogin');
        }
        return this.i18n.translate('printTemplates.saveForbidden');
      }
    }
    return this.i18n.translate('printTemplates.saveError');
  }
}
