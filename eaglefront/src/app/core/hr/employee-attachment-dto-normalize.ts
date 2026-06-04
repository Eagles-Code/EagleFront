import type { EmployeeAttachmentDto } from '../models/employee-attachment.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  return v === null || v === undefined ? '' : String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeEmployeeAttachment(raw: unknown): EmployeeAttachmentDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const uploaded = o['uploadedAt'] ?? o['UploadedAt'];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    employeePublicId:
      normalizeGuidString(str(o, 'employeePublicId', 'EmployeePublicId')) ||
      str(o, 'employeePublicId', 'EmployeePublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    filePath: str(o, 'filePath', 'FilePath'),
    fileSize: num(o, 'fileSize', 'FileSize', 0),
    uploadedAt: uploaded ? String(uploaded) : '',
  };
}

export function normalizeEmployeeAttachmentList(raw: unknown): EmployeeAttachmentDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeEmployeeAttachment(row));
}
