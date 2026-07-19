import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  RoutingOperationStatus,
  type BomRoutingOperationDetailDto,
  type BomRoutingOperationPayload,
} from './bom.model';
import type { RoutingOperationStatusValue } from './bom.model';

export interface DraftRoutingOperation {
  id: string;
  sequenceNo: number;
  workCenterPublicId: string;
  nameAr: string;
  nameEn: string;
  setupTimeMinutes: number;
  runTimeMinutesPerUnit: number;
  status: RoutingOperationStatusValue;
}

export type RoutingOperationValidationKey =
  | 'manufacturingBomForm.validation.workCenterRequired'
  | 'manufacturingBomForm.validation.nameArRequired'
  | 'manufacturingBomForm.validation.nameEnRequired';

let localIdCounter = 0;

export function newRoutingOperationLocalId(): string {
  localIdCounter += 1;
  return `routing-op-${localIdCounter}`;
}

export function computeNextRoutingSequence(operations: readonly { sequenceNo: number }[]): number {
  if (operations.length === 0) {
    return 10;
  }
  return Math.max(...operations.map((op) => op.sequenceNo)) + 10;
}

export function mapDetailOperationsToDraft(operations: BomRoutingOperationDetailDto[]): DraftRoutingOperation[] {
  return operations.map((op) => ({
    id: newRoutingOperationLocalId(),
    sequenceNo: op.sequenceNo,
    workCenterPublicId: op.workCenterPublicId,
    nameAr: op.nameAr,
    nameEn: op.nameEn,
    setupTimeMinutes: op.setupTimeMinutes,
    runTimeMinutesPerUnit: op.runTimeMinutesPerUnit,
    status: op.status ?? RoutingOperationStatus.Active,
  }));
}

export function draftOperationsToPayload(operations: DraftRoutingOperation[]): BomRoutingOperationPayload[] {
  return operations.map((op) => ({
    sequenceNo: op.sequenceNo,
    workCenterPublicId: op.workCenterPublicId,
    nameAr: op.nameAr,
    nameEn: op.nameEn,
    setupTimeMinutes: op.setupTimeMinutes,
    runTimeMinutesPerUnit: op.runTimeMinutesPerUnit,
    status: op.status ?? RoutingOperationStatus.Active,
  }));
}

export function validateDraftRoutingOperation(input: {
  workCenterPublicId: string;
  nameAr: string;
  nameEn: string;
}): RoutingOperationValidationKey | null {
  if (!normalizeGuidString(input.workCenterPublicId)) {
    return 'manufacturingBomForm.validation.workCenterRequired';
  }
  if (!input.nameAr.trim()) {
    return 'manufacturingBomForm.validation.nameArRequired';
  }
  if (!input.nameEn.trim()) {
    return 'manufacturingBomForm.validation.nameEnRequired';
  }
  return null;
}

export function createDraftRoutingOperation(input: {
  sequenceNo: number;
  workCenterPublicId: string;
  nameAr: string;
  nameEn: string;
  setupTimeMinutes: number;
  runTimeMinutesPerUnit: number;
  status?: RoutingOperationStatusValue;
}): DraftRoutingOperation {
  return {
    id: newRoutingOperationLocalId(),
    sequenceNo: input.sequenceNo,
    workCenterPublicId: normalizeGuidString(input.workCenterPublicId) ?? input.workCenterPublicId,
    nameAr: input.nameAr.trim(),
    nameEn: input.nameEn.trim(),
    setupTimeMinutes: Number(input.setupTimeMinutes) || 0,
    runTimeMinutesPerUnit: Number(input.runTimeMinutesPerUnit) || 0,
    status: input.status ?? RoutingOperationStatus.Active,
  };
}

export function createEmptyRoutingOperationDraft(sequenceNo: number): DraftRoutingOperation {
  return createDraftRoutingOperation({
    sequenceNo,
    workCenterPublicId: '',
    nameAr: '',
    nameEn: '',
    setupTimeMinutes: 0,
    runTimeMinutesPerUnit: 0,
    status: RoutingOperationStatus.Active,
  });
}
