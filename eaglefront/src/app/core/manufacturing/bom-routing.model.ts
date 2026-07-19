import type { BomStatusValue } from './bom.model';
import {
  BomRoutingNoteAccentKind,
  RoutingOperationStatus,
  type BomRoutingNoteAccentKindValue,
  type BomRoutingOperationDetailDto,
  type RoutingOperationStatusValue,
} from './bom.model';

export interface BomRoutingNoteDto {
  publicId: string;
  sortOrder: number;
  textAr: string;
  textEn: string;
  accentKind: BomRoutingNoteAccentKindValue;
}

export interface BomRoutingNotePayload {
  sortOrder: number;
  textAr: string;
  textEn: string;
  accentKind: BomRoutingNoteAccentKindValue;
}

export interface BomRoutingSummaryDto {
  bomPublicId: string;
  bomCode: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  version: number;
  status: BomStatusValue;
  totalSetupTimeMinutes: number;
  averageCycleTimeMinutesPerUnit: number;
  workCenterCount: number;
  routingEfficiencyPercent: number;
  operations: BomRoutingOperationDetailDto[];
  notes: BomRoutingNoteDto[];
  technicalDiagramAttachmentPublicId: string | null;
}

export interface BomRoutingPrintDataDto {
  summary: BomRoutingSummaryDto;
  generatedAtUtc: string;
}

export interface BomRoutingDiagramAttachmentDto {
  publicId: string;
  bomPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export { BomRoutingNoteAccentKind, RoutingOperationStatus };
