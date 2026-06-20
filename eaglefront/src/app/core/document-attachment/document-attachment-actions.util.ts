import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import type { DocumentAttachmentItem } from './document-attachments-section.component';

export function downloadDocumentAttachment(
  http: HttpClient,
  path: string,
  fileName: string,
): Observable<void> {
  return http.get(path, { responseType: 'blob' }).pipe(
    map((blob) => {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.click();
      URL.revokeObjectURL(url);
    }),
    map(() => undefined),
  );
}

export function mapAttachmentsFromDetail(
  attachments: Array<{ publicId: string; fileName: string; fileSize: number; uploadedAt?: string }>,
): DocumentAttachmentItem[] {
  return attachments.map((a) => ({
    publicId: a.publicId,
    fileName: a.fileName,
    fileSize: a.fileSize,
    uploadedAt: a.uploadedAt,
  }));
}
