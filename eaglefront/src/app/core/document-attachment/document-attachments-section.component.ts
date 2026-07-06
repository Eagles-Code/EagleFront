import {
  Component,
  ElementRef,
  ViewChild,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { DocumentAttachmentItem } from './document-attachment.model';
import {
  ATTACHMENT_ACCEPT,
  formatAttachmentFileSize,
  validateDocumentAttachment,
} from './document-attachment.util';

export type { DocumentAttachmentItem } from './document-attachment.model';

@Component({
  selector: 'app-document-attachments-section',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './document-attachments-section.component.html',
  styleUrl: './document-attachments-section.component.scss',
  host: {
    '[class.doc-att--compact]': 'compact()',
  },
})
export class DocumentAttachmentsSectionComponent {
  readonly i18nPrefix = input.required<string>();
  readonly attachments = input.required<DocumentAttachmentItem[]>();
  readonly canEdit = input(false);
  readonly pendingSave = input(false);
  readonly compact = input(false);
  readonly hideLabel = input(false);
  readonly uploadBusy = input(false);
  readonly downloadBusyId = input<string | null>(null);
  readonly attachmentAccept = input(ATTACHMENT_ACCEPT);

  readonly uploadRequested = output<File>();
  readonly deleteRequested = output<string>();
  readonly downloadRequested = output<DocumentAttachmentItem>();
  readonly validationError = output<'type' | 'size'>();

  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;

  protected readonly formatFileSize = formatAttachmentFileSize;
  protected readonly validationMessage = signal<'type' | 'size' | null>(null);

  protected isPdfFile(fileName: string): boolean {
    return fileName.trim().toLowerCase().endsWith('.pdf');
  }

  protected onDropzoneClick(): void {
    if (!this.canEdit() || this.uploadBusy()) {
      return;
    }
    this.triggerUpload();
  }

  protected onDropzoneKeydown(event: Event): void {
    event.preventDefault();
    this.onDropzoneClick();
  }

  protected triggerUpload(): void {
    this.validationMessage.set(null);
    this.fileInput?.nativeElement?.click();
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.canEdit()) {
      return;
    }

    const validation = validateDocumentAttachment(file);
    if (validation !== 'ok') {
      this.validationMessage.set(validation);
      this.validationError.emit(validation);
      return;
    }

    this.validationMessage.set(null);
    this.uploadRequested.emit(file);
  }

  protected onDelete(publicId: string): void {
    if (!this.canEdit()) {
      return;
    }
    this.deleteRequested.emit(publicId);
  }

  protected onDownload(item: DocumentAttachmentItem): void {
    this.downloadRequested.emit(item);
  }
}
