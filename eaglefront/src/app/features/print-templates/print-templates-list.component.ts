import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, effect } from '@angular/core';
import { toastPermissionWarning } from '../../core/ui/toast-feedback.util';
import { ToastService } from '../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { createToastErrorSignal } from '../../core/ui/transient-message.util';
import {
  authCanCreatePrintTemplates,
  authCanEditPrintTemplates,
  authCanManagePrintTemplates,
} from '../../core/print-export/print-export-permissions';
import { AuthService } from '../../core/auth/auth.service';
import {
  PRINT_DOCUMENT_KIND_I18N,
  isPrintDocumentKind,
} from '../../core/print-export/print-document-kinds';
import type { PrintTemplateListItem } from '../../core/print-export/models/print-template.model';
import { TemplateService } from '../../core/print-export/services/template.service';

@Component({
  selector: 'app-print-templates-list',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './print-templates-list.component.html',
  styleUrl: './print-templates-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrintTemplatesListComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly templateApi = inject(TemplateService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly items = signal<PrintTemplateListItem[]>([]);
  constructor() {
    effect(() => {
      if (!this.canView()) {
        toastPermissionWarning(this.toast, this.i18n.translate('printTemplates.noPermission'), 'print-templates-list-perm-0');
      }
    });

    this.reload();
  }

  protected canView(): boolean {
    return authCanManagePrintTemplates(this.auth);
  }

  protected canCreate(): boolean {
    return authCanCreatePrintTemplates(this.auth);
  }

  protected canEdit(): boolean {
    return authCanEditPrintTemplates(this.auth);
  }

  protected reload(): void {
    this.loading.set(true);
    this.templateApi
      .listTemplates()
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (rows) => this.items.set(rows),
        error: () => this.error.set(this.i18n.translate('printExport.previewError')),
      });
  }

  protected setDefault(publicId: string): void {
    this.templateApi.setDefaultTemplate(publicId).subscribe({ next: () => this.reload() });
  }

  protected kindLabel(kind: string): string {
    if (isPrintDocumentKind(kind)) {
      return this.i18n.translate(PRINT_DOCUMENT_KIND_I18N[kind]);
    }
    return kind;
  }

  protected deleteTemplate(publicId: string, isSystem: boolean): void {
    if (isSystem || !this.canEdit()) {
      return;
    }
    this.templateApi.deleteTemplate(publicId).subscribe({ next: () => this.reload() });
  }
}
