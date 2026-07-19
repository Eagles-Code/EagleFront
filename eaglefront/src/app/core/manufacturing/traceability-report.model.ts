export interface TraceabilityReportRowDto {
  productionOrderPublicId: string;
  productionOrderDocumentNo: string;
  parentBatchPublicId: string | null;
  parentBatchNo: string | null;
  componentBatchPublicId: string;
  componentBatchNo: string;
  qty: number;
}

export interface TraceabilityReportQuery {
  branchPublicId: string;
  batchPublicId?: string | null;
  productPublicId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
}
