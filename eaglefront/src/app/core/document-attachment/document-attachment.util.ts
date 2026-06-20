export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const ATTACHMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);

export type DocumentAttachmentValidation = 'ok' | 'type' | 'size';

export function validateDocumentAttachment(file: File): DocumentAttachmentValidation {
  const name = file.name.trim().toLowerCase();
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return 'type';
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return 'size';
  }
  return 'ok';
}

export function formatAttachmentFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
