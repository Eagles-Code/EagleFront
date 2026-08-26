import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type {
  MasterDataImportBatchDetailDto,
  MasterDataImportCommitState,
  MasterDataImportDocumentStatus,
  MasterDataImportLineDto,
  MasterDataImportLineStatus,
  MasterDataImportSummary,
  MasterDataImportUploadResultDto,
} from '../models/master-data-import.model';
import {
  MD_COMMIT_FAILED,
  MD_COMMIT_NONE,
  MD_COMMIT_QUEUED,
  MD_COMMIT_RUNNING,
  MD_IMPORT_STATUS_CANCELLED,
  MD_IMPORT_STATUS_DRAFT,
  MD_IMPORT_STATUS_POSTED,
  MD_LINE_ERROR,
  MD_LINE_VALID,
} from '../models/master-data-import.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

const IMPORT_STATUS: Record<string, MasterDataImportDocumentStatus> = {
  Draft: MD_IMPORT_STATUS_DRAFT,
  Posted: MD_IMPORT_STATUS_POSTED,
  Cancelled: MD_IMPORT_STATUS_CANCELLED,
  '1': MD_IMPORT_STATUS_DRAFT,
  '4': MD_IMPORT_STATUS_POSTED,
  '5': MD_IMPORT_STATUS_CANCELLED,
};

const LINE_STATUS: Record<string, MasterDataImportLineStatus> = {
  Valid: MD_LINE_VALID,
  Error: MD_LINE_ERROR,
  '1': MD_LINE_VALID,
  '2': MD_LINE_ERROR,
};

const COMMIT_STATE: Record<string, MasterDataImportCommitState> = {
  None: MD_COMMIT_NONE,
  Queued: MD_COMMIT_QUEUED,
  Running: MD_COMMIT_RUNNING,
  Failed: MD_COMMIT_FAILED,
  '0': MD_COMMIT_NONE,
  '1': MD_COMMIT_QUEUED,
  '2': MD_COMMIT_RUNNING,
  '3': MD_COMMIT_FAILED,
};

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  return v === null || v === undefined ? '' : String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s || null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, fallback = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === true || v === false) {
    return v;
  }
  return fallback;
}

function normalizeDisplayFields(raw: unknown): Record<string, string | null> {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    out[k] = v === null || v === undefined ? null : String(v);
  }
  return out;
}

function normalizeLine(raw: unknown): MasterDataImportLineDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')),
    rowNumber: num(o, 'rowNumber', 'RowNumber', 0),
    lineStatus: parseApiEnum(
      pickField(o, 'lineStatus', 'LineStatus'),
      LINE_STATUS,
      MD_LINE_VALID,
    ),
    displayFields: normalizeDisplayFields(o['displayFields'] ?? o['DisplayFields']),
    errorMessage: strNull(o, 'errorMessage', 'ErrorMessage'),
    errorCode: strNull(o, 'errorCode', 'ErrorCode'),
  };
}

export function normalizeMasterDataImportBatchDetail(raw: unknown): MasterDataImportBatchDetailDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  const errorRowsRaw = (o['errorRowNumbers'] ?? o['ErrorRowNumbers'] ?? []) as unknown[];
  const branchPid = strNull(o, 'branchPublicId', 'BranchPublicId');

  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')),
    entityType: num(o, 'entityType', 'EntityType', 0),
    status: parseApiEnum(pickField(o, 'status', 'Status'), IMPORT_STATUS, MD_IMPORT_STATUS_DRAFT),
    sourceFileName: strNull(o, 'sourceFileName', 'SourceFileName'),
    summaryJson: strNull(o, 'summaryJson', 'SummaryJson'),
    branchPublicId: branchPid ? normalizeGuidString(branchPid) : null,
    importedAt: str(o, 'importedAt', 'ImportedAt'),
    hasErrors: bool(o, 'hasErrors', 'HasErrors'),
    errorRowNumbers: errorRowsRaw.map((n) => Number(n)).filter((n) => Number.isFinite(n)),
    lines: linesRaw.map(normalizeLine),
    commitState: parseApiEnum(
      pickField(o, 'commitState', 'CommitState'),
      COMMIT_STATE,
      MD_COMMIT_NONE,
    ),
    commitErrorMessage: strNull(o, 'commitErrorMessage', 'CommitErrorMessage'),
    commitStartedAt: strNull(o, 'commitStartedAt', 'CommitStartedAt'),
    commitCompletedAt: strNull(o, 'commitCompletedAt', 'CommitCompletedAt'),
  };
}

export function normalizeMasterDataImportUploadResult(raw: unknown): MasterDataImportUploadResultDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    batchPublicId: normalizeGuidString(str(o, 'batchPublicId', 'BatchPublicId')),
  };
}

export function parseMasterDataImportSummary(json: string | null): MasterDataImportSummary | null {
  if (!json?.trim()) {
    return null;
  }
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    return {
      totalRows: num(o, 'totalRows', 'TotalRows', 0),
      validCount: num(o, 'validCount', 'ValidCount', 0),
      errorCount: num(o, 'errorCount', 'ErrorCount', 0),
    };
  } catch {
    return null;
  }
}
