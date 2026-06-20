import { normalizeGuidString } from '../organizations/organization-dto-normalize';

export interface DocumentAttachmentBaseDto {
  publicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) return '';
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeDocumentAttachmentBase(raw: unknown): DocumentAttachmentBaseDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    filePath: str(o, 'filePath', 'FilePath'),
    fileSize: num(o, 'fileSize', 'FileSize', 0),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
  };
}
