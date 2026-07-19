/** `ManufacturingCostingMethod` — `GET/PUT /api/manufacturing/settings` */
export const ManufacturingCostingMethod = {
  Actual: 1,
  Standard: 2,
} as const;

export type ManufacturingCostingMethodValue =
  (typeof ManufacturingCostingMethod)[keyof typeof ManufacturingCostingMethod];

/** `WorkOrderSchedulingMode` */
export const WorkOrderSchedulingMode = {
  Automatic: 1,
  ManualOnly: 2,
} as const;

export type WorkOrderSchedulingModeValue =
  (typeof WorkOrderSchedulingMode)[keyof typeof WorkOrderSchedulingMode];

/** `GET /api/manufacturing/settings` */
export interface ManufacturingSettingsDto {
  publicId: string | null;
  defaultWipAccountPublicId: string | null;
  defaultProductionVarianceAccountPublicId: string | null;
  defaultOverheadAbsorptionAccountPublicId: string | null;
  defaultLaborClearingAccountPublicId: string | null;
  costingMethod: ManufacturingCostingMethodValue;
  isBomManagementEnabled: boolean;
  isWorkCentersEnabled: boolean;
  workOrderSchedulingMode: WorkOrderSchedulingModeValue;
}

export interface ManufacturingSettingsUpsertPayload {
  branchPublicId: string;
  defaultWipAccountPublicId: string | null;
  defaultProductionVarianceAccountPublicId: string | null;
  defaultOverheadAbsorptionAccountPublicId: string | null;
  defaultLaborClearingAccountPublicId: string | null;
  costingMethod: ManufacturingCostingMethodValue;
  isBomManagementEnabled: boolean;
  isWorkCentersEnabled: boolean;
  workOrderSchedulingMode: WorkOrderSchedulingModeValue;
}
