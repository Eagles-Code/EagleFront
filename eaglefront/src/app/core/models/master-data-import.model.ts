/** DocumentStatus: Draft=1, Posted=4, Cancelled=5 */
export type MasterDataImportDocumentStatus = 1 | 4 | 5;

export const MD_IMPORT_STATUS_DRAFT: MasterDataImportDocumentStatus = 1;
export const MD_IMPORT_STATUS_POSTED: MasterDataImportDocumentStatus = 4;
export const MD_IMPORT_STATUS_CANCELLED: MasterDataImportDocumentStatus = 5;

/** MasterDataImportLineStatus: Valid=1, Error=2 */
export type MasterDataImportLineStatus = 1 | 2;

export const MD_LINE_VALID: MasterDataImportLineStatus = 1;
export const MD_LINE_ERROR: MasterDataImportLineStatus = 2;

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
}

export interface MasterDataImportUploadResultDto {
  batchPublicId: string;
}
