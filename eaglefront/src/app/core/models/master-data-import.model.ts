/** DocumentStatus: Draft=1, Posted=4, Cancelled=5 */
export type MasterDataImportDocumentStatus = 1 | 4 | 5;

export const MD_IMPORT_STATUS_DRAFT: MasterDataImportDocumentStatus = 1;
export const MD_IMPORT_STATUS_POSTED: MasterDataImportDocumentStatus = 4;
export const MD_IMPORT_STATUS_CANCELLED: MasterDataImportDocumentStatus = 5;

/** MasterDataImportLineStatus: Valid=1, Error=2 */
export type MasterDataImportLineStatus = 1 | 2;

export const MD_LINE_VALID: MasterDataImportLineStatus = 1;
export const MD_LINE_ERROR: MasterDataImportLineStatus = 2;

/** MasterDataImportCommitState: None=0, Queued=1, Running=2, Failed=3 */
export type MasterDataImportCommitState = 0 | 1 | 2 | 3;

export const MD_COMMIT_NONE: MasterDataImportCommitState = 0;
export const MD_COMMIT_QUEUED: MasterDataImportCommitState = 1;
export const MD_COMMIT_RUNNING: MasterDataImportCommitState = 2;
export const MD_COMMIT_FAILED: MasterDataImportCommitState = 3;

export interface MasterDataImportSummary {
  totalRows: number;
  validCount: number;
  errorCount: number;
}

export interface MasterDataImportLineDto {
  publicId: string;
  rowNumber: number;
  lineStatus: MasterDataImportLineStatus;
  displayFields: Record<string, string | null>;
  errorMessage: string | null;
  errorCode: string | null;
}

export interface MasterDataImportBatchDetailDto {
  publicId: string;
  entityType: number;
  status: MasterDataImportDocumentStatus;
  sourceFileName: string | null;
  summaryJson: string | null;
  branchPublicId: string | null;
  importedAt: string;
  hasErrors: boolean;
  errorRowNumbers: number[];
  lines: MasterDataImportLineDto[];
  commitState: MasterDataImportCommitState;
  commitErrorMessage: string | null;
  commitStartedAt: string | null;
  commitCompletedAt: string | null;
}

export interface MasterDataImportUploadResultDto {
  batchPublicId: string;
}
