/** `ProjectStatus` enum from API */
export const ProjectStatus = {
  Draft: 1,
  Active: 2,
  OnHold: 3,
  Completed: 4,
  Closed: 5,
  Cancelled: 6,
} as const;

export type ProjectStatusValue = (typeof ProjectStatus)[keyof typeof ProjectStatus];

/** `ProjectBillingMethod` enum from API */
export const ProjectBillingMethod = {
  FixedPrice: 1,
  TimeAndMaterial: 2,
  Milestone: 3,
  PercentageOfCompletion: 4,
} as const;

export type ProjectBillingMethodValue = (typeof ProjectBillingMethod)[keyof typeof ProjectBillingMethod];

/** `GET /api/projects/projects` row */
export interface ProjectListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  status: ProjectStatusValue;
  contractValue: number;
  completionPercentage: number;
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  projectManagerNameAr: string;
  projectManagerNameEn: string;
}

/** `GET /api/projects/projects/{publicId}` */
export interface ProjectDetailDto {
  publicId: string;
  code: string;
  branchPublicId: string;
  nameAr: string;
  nameEn: string;
  description: string | null;
  clientPartnerPublicId: string;
  projectManagerEmployeePublicId: string;
  primaryCostCenterPublicId: string | null;
  projectTemplatePublicId: string | null;
  billingMethod: ProjectBillingMethodValue;
  contractValue: number;
  currencyPublicId: string;
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  actualStartDate: string | null;
  actualEndDate: string | null;
  status: ProjectStatusValue;
  completionPercentage: number;
  createdAt: string | null;
  updatedAt: string | null;
}

/** `GET /api/projects/projects/{publicId}/summary` */
export interface ProjectSummaryDto {
  projectPublicId: string;
  projectCode: string;
  budgetAmount: number;
  actualAmount: number;
  committedAmount: number;
  remainingAmount: number;
  revenueAmount: number;
  profitAmount: number;
  marginPercent: number;
  completionPercentage: number;
  estimateAtCompletion: number;
  estimateToComplete: number;
  primaryCostCenterPublicId: string | null;
  costCenterBudget: number;
  costCenterActual: number;
  costCenterCommitted: number;
}

export interface ProjectsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  branchPublicId?: string | null;
  status?: ProjectStatusValue | null;
}

export interface ProjectCreatePayload {
  branchPublicId: string;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  clientPartnerPublicId: string;
  projectManagerEmployeePublicId: string;
  parentCostCenterPublicId?: string | null;
  costCenterAnnualBudget?: number | null;
  projectTemplatePublicId?: string | null;
  billingMethod: ProjectBillingMethodValue;
  contractValue: number;
  currencyPublicId: string;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  applyTemplate?: boolean;
}

export interface ProjectUpdatePayload {
  publicId: string;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  clientPartnerPublicId: string;
  projectManagerEmployeePublicId: string;
  projectTemplatePublicId?: string | null;
  billingMethod: ProjectBillingMethodValue;
  contractValue: number;
  currencyPublicId: string;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  actualStartDate?: string | null;
  actualEndDate?: string | null;
  completionPercentage: number;
}

/** Shared document workflow status (progress claims, etc.). */
export const ProjectDocumentWorkflowStatus = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Posted: 4,
  Cancelled: 5,
  Closed: 6,
  UnderDelivery: 7,
} as const;

export type ProjectDocumentWorkflowStatusValue =
  (typeof ProjectDocumentWorkflowStatus)[keyof typeof ProjectDocumentWorkflowStatus];

/** `ProjectWorkItemType` enum from API */
export const ProjectWorkItemType = {
  Phase: 1,
  Deliverable: 2,
  Package: 3,
  TaskGroup: 4,
  MilestoneContainer: 5,
  Sprint: 6,
  Epic: 7,
  UserStory: 8,
  BacklogItem: 9,
} as const;

export type ProjectWorkItemTypeValue = (typeof ProjectWorkItemType)[keyof typeof ProjectWorkItemType];

/** `ProjectTaskStatus` enum from API */
export const ProjectTaskStatus = {
  NotStarted: 1,
  InProgress: 2,
  Completed: 3,
  OnHold: 4,
  Cancelled: 5,
} as const;

export type ProjectTaskStatusValue = (typeof ProjectTaskStatus)[keyof typeof ProjectTaskStatus];

/** `ProjectTaskPriority` enum from API */
export const ProjectTaskPriority = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
} as const;

export type ProjectTaskPriorityValue = (typeof ProjectTaskPriority)[keyof typeof ProjectTaskPriority];

/** `ProjectMilestoneType` enum from API */
export const ProjectMilestoneType = {
  BillingTrigger: 1,
  Approval: 2,
  Completion: 3,
} as const;

export type ProjectMilestoneTypeValue = (typeof ProjectMilestoneType)[keyof typeof ProjectMilestoneType];

/** `ProjectTimesheetApprovalStatus` enum from API */
export const ProjectTimesheetApprovalStatus = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Rejected: 4,
} as const;

export type ProjectTimesheetApprovalStatusValue =
  (typeof ProjectTimesheetApprovalStatus)[keyof typeof ProjectTimesheetApprovalStatus];

/** `ProjectSubcontractStatus` enum from API */
export const ProjectSubcontractStatus = {
  Draft: 1,
  Active: 2,
  Completed: 3,
  Closed: 4,
  Cancelled: 5,
} as const;

export type ProjectSubcontractStatusValue =
  (typeof ProjectSubcontractStatus)[keyof typeof ProjectSubcontractStatus];

/** `ProjectChangeRequestStatus` enum from API */
export const ProjectChangeRequestStatus = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Rejected: 4,
  Cancelled: 5,
} as const;

export type ProjectChangeRequestStatusValue =
  (typeof ProjectChangeRequestStatus)[keyof typeof ProjectChangeRequestStatus];

/** `ProjectProgressClaimBillingMethod` enum from API */
export const ProjectProgressClaimBillingMethod = {
  Milestone: 1,
  Percentage: 2,
  TimeAndMaterial: 3,
  FixedPrice: 4,
} as const;

export type ProjectProgressClaimBillingMethodValue =
  (typeof ProjectProgressClaimBillingMethod)[keyof typeof ProjectProgressClaimBillingMethod];

/** `ProjectRiskProbability` enum from API */
export const ProjectRiskProbability = {
  Low: 1,
  Medium: 2,
  High: 3,
  VeryHigh: 4,
} as const;

export type ProjectRiskProbabilityValue =
  (typeof ProjectRiskProbability)[keyof typeof ProjectRiskProbability];

/** `ProjectRiskImpact` enum from API */
export const ProjectRiskImpact = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
} as const;

export type ProjectRiskImpactValue = (typeof ProjectRiskImpact)[keyof typeof ProjectRiskImpact];

/** `ProjectRiskStatus` enum from API */
export const ProjectRiskStatus = {
  Open: 1,
  Mitigated: 2,
  Closed: 3,
} as const;

export type ProjectRiskStatusValue = (typeof ProjectRiskStatus)[keyof typeof ProjectRiskStatus];

/** `ProjectDocumentStatus` enum from API (project document library). */
export const ProjectDocumentStatus = {
  Draft: 1,
  Active: 2,
  Completed: 3,
  Closed: 4,
} as const;

export type ProjectDocumentStatusValue =
  (typeof ProjectDocumentStatus)[keyof typeof ProjectDocumentStatus];

/** `ProjectResourceType` enum from API */
export const ProjectResourceType = {
  Employee: 1,
  Equipment: 2,
  Vehicle: 3,
  Machine: 4,
} as const;

export type ProjectResourceTypeValue = (typeof ProjectResourceType)[keyof typeof ProjectResourceType];

/** Work items (WBS) tree node */
export interface ProjectWorkItemTreeNodeDto {
  publicId: string;
  parentWorkItemPublicId: string | null;
  workItemType: ProjectWorkItemTypeValue;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  children: ProjectWorkItemTreeNodeDto[];
}

/** Work item detail */
export interface ProjectWorkItemDetailDto {
  publicId: string;
  projectPublicId: string;
  parentWorkItemPublicId: string | null;
  workItemType: ProjectWorkItemTypeValue;
  nameAr: string;
  nameEn: string;
  description: string | null;
  sortOrder: number;
}

export interface ProjectWorkItemCreatePayload {
  parentWorkItemPublicId?: string | null;
  workItemType: ProjectWorkItemTypeValue;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  sortOrder: number;
}

export interface ProjectWorkItemUpdatePayload {
  workItemType: ProjectWorkItemTypeValue;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  sortOrder: number;
}

/** Project task list/detail */
export interface ProjectTaskListItemDto {
  publicId: string;
  projectPublicId: string;
  workItemPublicId: string;
  workItemNameAr: string;
  workItemNameEn: string;
  nameAr: string;
  nameEn: string;
  status: ProjectTaskStatusValue;
  priority: ProjectTaskPriorityValue;
  completionPercentage: number;
  assignedEmployeePublicId: string | null;
  assignedEmployeeNameAr: string | null;
  assignedEmployeeNameEn: string | null;
  startDate: string | null;
  finishDate: string | null;
}

export interface ProjectTaskDetailDto {
  publicId: string;
  projectPublicId: string;
  workItemPublicId: string;
  nameAr: string;
  nameEn: string;
  description: string | null;
  estimatedHours: number;
  actualHours: number;
  estimatedCost: number;
  actualCost: number;
  assignedEmployeePublicId: string | null;
  priority: ProjectTaskPriorityValue;
  status: ProjectTaskStatusValue;
  completionPercentage: number;
  startDate: string | null;
  finishDate: string | null;
}

export interface ProjectTasksListQuery {
  workItemPublicId?: string | null;
}

/** `GET /api/projects/projects/my-tasks` row */
export interface MyProjectTaskListItemDto extends ProjectTaskListItemDto {
  projectPublicId: string;
  projectCode: string;
  projectNameAr: string;
  projectNameEn: string;
}

export interface MyProjectTasksListQuery {
  search?: string | null;
  status?: ProjectTaskStatusValue | null;
  priority?: ProjectTaskPriorityValue | null;
}

export interface ProjectTaskCreatePayload {
  workItemPublicId: string;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  estimatedHours: number;
  estimatedCost: number;
  assignedEmployeePublicId?: string | null;
  priority: ProjectTaskPriorityValue;
  startDate?: string | null;
  finishDate?: string | null;
}

export interface ProjectTaskUpdatePayload {
  nameAr: string;
  nameEn: string;
  description?: string | null;
  estimatedHours: number;
  actualHours: number;
  estimatedCost: number;
  actualCost: number;
  assignedEmployeePublicId?: string | null;
  priority: ProjectTaskPriorityValue;
  status: ProjectTaskStatusValue;
  completionPercentage: number;
  startDate?: string | null;
  finishDate?: string | null;
}

/** `ProjectTaskDependencyType` enum from API */
export const ProjectTaskDependencyType = {
  FinishToStart: 1,
  StartToStart: 2,
  FinishToFinish: 3,
  StartToFinish: 4,
} as const;

export type ProjectTaskDependencyTypeValue =
  (typeof ProjectTaskDependencyType)[keyof typeof ProjectTaskDependencyType];

export interface ProjectTaskDependencyListItemDto {
  publicId: string;
  predecessorTaskPublicId: string;
  successorTaskPublicId: string;
  dependencyType: ProjectTaskDependencyTypeValue;
  leadLagDays: number;
}

export interface ProjectTaskDependencyDetailDto {
  publicId: string;
  projectPublicId: string;
  predecessorTaskPublicId: string;
  successorTaskPublicId: string;
  dependencyType: ProjectTaskDependencyTypeValue;
  leadLagDays: number;
}

export interface ProjectTaskDependencyCreatePayload {
  predecessorTaskPublicId: string;
  successorTaskPublicId: string;
  dependencyType: ProjectTaskDependencyTypeValue;
  leadLagDays: number;
}

export interface ProjectTaskDependencyUpdatePayload {
  dependencyType: ProjectTaskDependencyTypeValue;
  leadLagDays: number;
}

/** Milestones */
export interface ProjectMilestoneListItemDto {
  publicId: string;
  milestoneType: ProjectMilestoneTypeValue;
  nameAr: string;
  nameEn: string;
  dueDate: string | null;
  sortOrder: number;
  isCompleted: boolean;
}

export interface ProjectMilestoneDetailDto {
  publicId: string;
  projectPublicId: string;
  milestoneType: ProjectMilestoneTypeValue;
  nameAr: string;
  nameEn: string;
  description: string | null;
  dueDate: string | null;
  billingPercentage: number | null;
  billingAmount: number | null;
  sortOrder: number;
  isCompleted: boolean;
}

export interface ProjectMilestoneCreatePayload {
  milestoneType: ProjectMilestoneTypeValue;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  dueDate?: string | null;
  billingPercentage?: number | null;
  billingAmount?: number | null;
  sortOrder: number;
}

export interface ProjectMilestoneUpdatePayload {
  milestoneType: ProjectMilestoneTypeValue;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  dueDate?: string | null;
  billingPercentage?: number | null;
  billingAmount?: number | null;
  sortOrder: number;
  isCompleted: boolean;
}

/** Budget lines */
export interface ProjectBudgetLineListItemDto {
  publicId: string;
  costCategoryPublicId: string;
  costCategoryCode: string;
  plannedAmount: number;
  actualAmount: number;
  committedAmount: number;
}

export interface ProjectBudgetLineDetailDto {
  publicId: string;
  projectPublicId: string;
  costCategoryPublicId: string;
  costCategoryCode: string;
  description: string | null;
  plannedAmount: number;
  actualAmount: number;
  committedAmount: number;
}

export interface ProjectBudgetLineCreatePayload {
  costCategoryPublicId: string;
  description?: string | null;
  plannedAmount: number;
}

export interface ProjectBudgetLineUpdatePayload {
  description?: string | null;
  plannedAmount: number;
  actualAmount: number;
  committedAmount: number;
}

/** Detailed budget setup */
export const ProjectDetailedBudgetStatus = {
  Draft: 1,
  Approved: 2,
} as const;

export type ProjectDetailedBudgetStatusValue =
  (typeof ProjectDetailedBudgetStatus)[keyof typeof ProjectDetailedBudgetStatus];

export interface ProjectBudgetLaborLineDto {
  publicId?: string | null;
  description: string;
  headCount: number;
  durationDays: number;
  dailyCost: number;
  totalAmount: number;
  sortOrder: number;
}

export interface ProjectBudgetMaterialLineDto {
  publicId?: string | null;
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  sortOrder: number;
}

export interface ProjectBudgetSubcontractLineDto {
  publicId?: string | null;
  serviceType: string;
  supplierPartnerPublicId: string;
  supplierPartnerNameAr?: string | null;
  supplierPartnerNameEn?: string | null;
  contractValue: number;
  sortOrder: number;
}

export interface ProjectBudgetEquipmentLineDto {
  publicId?: string | null;
  description: string;
  rentalDays: number;
  dailyRate: number;
  totalAmount: number;
  sortOrder: number;
}

export interface ProjectDetailedBudgetDto {
  publicId?: string | null;
  projectPublicId: string;
  status: ProjectDetailedBudgetStatusValue;
  targetProfitPercent: number;
  contingencyPercent: number;
  recommendedContingencyPercent: number;
  expectedStartDate?: string | null;
  totalEstimatedAmount: number;
  finalAmount: number;
  laborTotal: number;
  materialsTotal: number;
  subcontractTotal: number;
  equipmentTotal: number;
  laborLines: ProjectBudgetLaborLineDto[];
  materialLines: ProjectBudgetMaterialLineDto[];
  subcontractLines: ProjectBudgetSubcontractLineDto[];
  equipmentLines: ProjectBudgetEquipmentLineDto[];
}

export interface ProjectDetailedBudgetSavePayload {
  targetProfitPercent: number;
  contingencyPercent: number;
  expectedStartDate?: string | null;
  laborLines: ProjectBudgetLaborLineDto[];
  materialLines: ProjectBudgetMaterialLineDto[];
  subcontractLines: ProjectBudgetSubcontractLineDto[];
  equipmentLines: ProjectBudgetEquipmentLineDto[];
}

export interface ProjectTimesheetListItemDto {
  publicId: string;
  taskPublicId: string;
  employeePublicId: string;
  workDate: string;
  hours: number;
  approvalStatus: ProjectTimesheetApprovalStatusValue;
}

export interface ProjectTimesheetDetailDto {
  publicId: string;
  projectPublicId: string;
  taskPublicId: string;
  employeePublicId: string;
  activity: string | null;
  workDate: string;
  hours: number;
  overtimeHours: number;
  costRate: number;
  billingRate: number;
  isBillable: boolean;
  approvalStatus: ProjectTimesheetApprovalStatusValue;
  comments: string | null;
}

export interface ProjectTimesheetsListQuery {
  approvalStatus?: ProjectTimesheetApprovalStatusValue | null;
}

/** `GET /api/projects/timesheet-approvals` row */
export interface ProjectTimesheetApprovalQueueItemDto {
  publicId: string;
  projectPublicId: string;
  projectCode: string;
  projectNameAr: string;
  projectNameEn: string;
  taskPublicId: string;
  taskNameAr: string;
  taskNameEn: string;
  employeePublicId: string;
  employeeNameAr: string;
  employeeNameEn: string;
  jobTitleAr: string | null;
  jobTitleEn: string | null;
  workDate: string;
  hours: number;
  overtimeHours: number;
  activity: string | null;
  comments: string | null;
  approvalStatus: ProjectTimesheetApprovalStatusValue;
}

/** `GET /api/projects/timesheet-approvals/summary` */
export interface ProjectTimesheetApprovalSummaryDto {
  pendingHours: number;
  pendingEmployees: number;
  averageHoursPerRecord: number;
}

/** `GET /api/projects/projects/my-timesheets` entry row */
export interface MyProjectTimesheetEntryDto {
  publicId: string;
  projectPublicId: string;
  projectCode: string;
  projectNameAr: string;
  projectNameEn: string;
  taskPublicId: string;
  taskNameAr: string;
  taskNameEn: string;
  workDate: string;
  hours: number;
  approvalStatus: ProjectTimesheetApprovalStatusValue;
}

/** `GET /api/projects/projects/my-timesheets` week payload */
export interface MyProjectTimesheetWeekDto {
  employeePublicId: string | null;
  weekStart: string;
  weekEnd: string;
  entries: MyProjectTimesheetEntryDto[];
}

export interface MyProjectTimesheetsListQuery {
  weekStart?: string | null;
}

export interface ProjectTimesheetCreatePayload {
  taskPublicId: string;
  employeePublicId: string;
  activity?: string | null;
  workDate: string;
  hours: number;
  overtimeHours: number;
  costRate: number;
  billingRate: number;
  isBillable: boolean;
  comments?: string | null;
}

export interface ProjectTimesheetUpdatePayload {
  taskPublicId: string;
  activity?: string | null;
  workDate: string;
  hours: number;
  overtimeHours: number;
  costRate: number;
  billingRate: number;
  isBillable: boolean;
  comments?: string | null;
}

/** Subcontract agreements */
export interface ProjectSubcontractListItemDto {
  publicId: string;
  documentNo: string;
  supplierPartnerPublicId: string;
  supplierCode: string;
  supplierNameAr: string;
  supplierNameEn: string;
  contractValue: number;
  startDate: string | null;
  endDate: string | null;
  paymentTerms: string | null;
  description: string | null;
  createdAt: string | null;
  billedAmount: number;
  compliancePercent: number;
  status: ProjectSubcontractStatusValue;
}

export interface ProjectSubcontractDetailDto {
  publicId: string;
  projectPublicId: string;
  documentNo: string;
  supplierPartnerPublicId: string;
  contractValue: number;
  retentionPercentage: number;
  retentionReleaseDate: string | null;
  startDate: string | null;
  endDate: string | null;
  paymentTerms: string | null;
  description: string | null;
  status: ProjectSubcontractStatusValue;
}

export interface ProjectSubcontractSummaryDto {
  totalCount: number;
  totalContractValue: number;
  draftCount: number;
  activeSupplierCount: number;
  committedPercent: number;
}

export interface ProjectSubcontractCreatePayload {
  supplierPartnerPublicId: string;
  contractValue: number;
  retentionPercentage: number;
  retentionReleaseDate?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  paymentTerms?: string | null;
  description?: string | null;
}

export interface ProjectSubcontractUpdatePayload {
  supplierPartnerPublicId: string;
  contractValue: number;
  retentionPercentage: number;
  retentionReleaseDate?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  paymentTerms?: string | null;
  description?: string | null;
}

/** Subcontract valuations */
export interface ProjectSubcontractValuationListItemDto {
  publicId: string;
  agreementPublicId: string;
  documentNo: string;
  valuationDate: string;
  grossAmount: number;
  retentionAmount: number;
  netAmount: number;
  status: ProjectDocumentWorkflowStatusValue;
}

export interface ProjectSubcontractValuationDetailDto {
  publicId: string;
  projectPublicId: string;
  agreementPublicId: string;
  documentNo: string;
  valuationDate: string;
  grossAmount: number;
  retentionAmount: number;
  netAmount: number;
  description: string | null;
  status: ProjectDocumentWorkflowStatusValue;
}

export interface ProjectSubcontractValuationsListQuery {
  agreementPublicId?: string | null;
  status?: ProjectDocumentWorkflowStatusValue | null;
}

export interface ProjectSubcontractValuationCreatePayload {
  agreementPublicId: string;
  valuationDate: string;
  grossAmount: number;
  retentionAmount: number;
  description?: string | null;
}

export interface ProjectSubcontractValuationUpdatePayload {
  valuationDate: string;
  grossAmount: number;
  retentionAmount: number;
  description?: string | null;
}

export interface ProjectSubcontractValuationPostPayload {
  warehousePublicId: string;
  serviceProductPublicId: string;
  unitPublicId: string;
  invoiceDate: string;
  dueDate?: string | null;
}

/** Change requests */
export interface ProjectChangeRequestListItemDto {
  publicId: string;
  documentNo: string;
  title: string;
  financialImpact: number | null;
  status: ProjectChangeRequestStatusValue;
}

export interface ProjectChangeRequestDetailDto {
  publicId: string;
  projectPublicId: string;
  documentNo: string;
  title: string;
  description: string | null;
  financialImpact: number | null;
  scheduleImpactDays: number | null;
  riskImpact: string | null;
  status: ProjectChangeRequestStatusValue;
}

export interface ProjectChangeRequestsListQuery {
  status?: ProjectChangeRequestStatusValue | null;
}

export interface ProjectChangeRequestCreatePayload {
  title: string;
  description?: string | null;
  financialImpact?: number | null;
  scheduleImpactDays?: number | null;
  riskImpact?: string | null;
}

export interface ProjectChangeRequestUpdatePayload {
  title: string;
  description?: string | null;
  financialImpact?: number | null;
  scheduleImpactDays?: number | null;
  riskImpact?: string | null;
}

/** Progress claims (client billing) */
export interface ProjectProgressClaimLineDto {
  publicId: string;
  milestonePublicId: string | null;
  description: string;
  amount: number;
  percentage: number | null;
  sortOrder: number;
}

export interface ProjectProgressClaimListItemDto {
  publicId: string;
  documentNo: string;
  billingMethod: ProjectProgressClaimBillingMethodValue;
  claimDate: string;
  claimAmount: number;
  status: ProjectDocumentWorkflowStatusValue;
}

export interface ProjectProgressClaimDetailDto {
  publicId: string;
  projectPublicId: string;
  documentNo: string;
  billingMethod: ProjectProgressClaimBillingMethodValue;
  claimDate: string;
  claimAmount: number;
  claimPercentage: number | null;
  description: string | null;
  status: ProjectDocumentWorkflowStatusValue;
  linkedSalesInvoicePublicId: string | null;
  lines: ProjectProgressClaimLineDto[];
}

export interface ProjectProgressClaimsListQuery {
  status?: ProjectDocumentWorkflowStatusValue | null;
}

export interface ProjectProgressClaimCreatePayload {
  billingMethod: ProjectProgressClaimBillingMethodValue;
  claimDate: string;
  claimAmount: number;
  claimPercentage?: number | null;
  description?: string | null;
}

export interface ProjectProgressClaimUpdatePayload {
  billingMethod: ProjectProgressClaimBillingMethodValue;
  claimDate: string;
  claimAmount: number;
  claimPercentage?: number | null;
  description?: string | null;
}

export interface ProjectProgressClaimPostPayload {
  serviceProductPublicId: string;
  unitPublicId: string;
  retentionAmount: number;
  invoiceDate: string;
  dueDate?: string | null;
}

export interface ProjectProgressClaimLineCreatePayload {
  milestonePublicId?: string | null;
  description: string;
  amount: number;
  percentage?: number | null;
  sortOrder: number;
}

export interface ProjectProgressClaimLineUpdatePayload {
  description: string;
  amount: number;
  percentage?: number | null;
  sortOrder: number;
}

/** Risks */
export interface ProjectRiskListItemDto {
  publicId: string;
  title: string;
  probability: ProjectRiskProbabilityValue;
  impact: ProjectRiskImpactValue;
  status: ProjectRiskStatusValue;
}

export interface ProjectRiskDetailDto {
  publicId: string;
  projectPublicId: string;
  title: string;
  description: string | null;
  probability: ProjectRiskProbabilityValue;
  impact: ProjectRiskImpactValue;
  ownerEmployeePublicId: string | null;
  mitigation: string | null;
  status: ProjectRiskStatusValue;
}

export interface ProjectRisksListQuery {
  status?: ProjectRiskStatusValue | null;
}

export interface ProjectRiskCreatePayload {
  title: string;
  description?: string | null;
  probability: ProjectRiskProbabilityValue;
  impact: ProjectRiskImpactValue;
  ownerEmployeePublicId?: string | null;
  mitigation?: string | null;
}

export interface ProjectRiskUpdatePayload {
  title: string;
  description?: string | null;
  probability: ProjectRiskProbabilityValue;
  impact: ProjectRiskImpactValue;
  ownerEmployeePublicId?: string | null;
  mitigation?: string | null;
  status: ProjectRiskStatusValue;
}

/** Document folders & library */
export interface ProjectDocumentFolderTreeNodeDto {
  publicId: string;
  parentFolderPublicId: string | null;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  children: ProjectDocumentFolderTreeNodeDto[];
}

export interface ProjectDocumentFolderCreatePayload {
  parentFolderPublicId?: string | null;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
}

export interface ProjectDocumentFolderUpdatePayload {
  nameAr: string;
  nameEn: string;
  sortOrder: number;
}

export interface ProjectDocumentListItemDto {
  publicId: string;
  projectPublicId: string;
  folderPublicId: string | null;
  name: string;
  status: ProjectDocumentStatusValue;
  currentVersionNumber: number;
  currentVersionPublicId: string | null;
  fileName: string | null;
  fileSize: number | null;
  uploadedAt: string | null;
  uploadedByNameAr: string | null;
  uploadedByNameEn: string | null;
}

export interface ProjectDocumentVersionDto {
  publicId: string;
  documentPublicId: string;
  versionNumber: number;
  isCurrent: boolean;
  fileName: string;
  fileSize: number;
  uploadedAt: string;
  uploadedByNameAr: string | null;
  uploadedByNameEn: string | null;
}

export interface ProjectDocumentsListQuery {
  folderPublicId?: string | null;
}

export interface ProjectDocumentCreatePayload {
  folderPublicId?: string | null;
  name: string;
  status: ProjectDocumentStatusValue;
  file: File;
}

export interface ProjectDocumentUpdatePayload {
  name: string;
  status: ProjectDocumentStatusValue;
  folderPublicId?: string | null;
}

/** Cost categories (master data) */
export interface ProjectCostCategoryListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProjectCostCategoryDetailDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

/** `GET /api/projects/templates` */
export interface ProjectTemplateListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  defaultBillingMethod: ProjectBillingMethodValue;
  isActive: boolean;
}

export interface ProjectTemplatesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  isActive?: boolean | null;
}

export interface ProjectCostCategoriesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  isActive?: boolean | null;
}

export interface ProjectCostCategoryCreatePayload {
  nameAr: string;
  nameEn: string;
  sortOrder: number;
}

export interface ProjectCostCategoryUpdatePayload {
  nameAr: string;
  nameEn: string;
  sortOrder: number;
}

/** Resource allocations */
export interface ProjectResourceAllocationListItemDto {
  publicId: string;
  resourceType: ProjectResourceTypeValue;
  employeePublicId: string | null;
  resourceName: string | null;
  allocationPercentage: number;
  startDate: string;
  endDate: string | null;
}

export interface ProjectResourceAllocationDetailDto {
  publicId: string;
  projectPublicId: string;
  resourceType: ProjectResourceTypeValue;
  employeePublicId: string | null;
  fixedAssetPublicId: string | null;
  resourceName: string | null;
  allocationPercentage: number;
  capacity: number | null;
  startDate: string;
  endDate: string | null;
}

export interface ProjectResourceAllocationCreatePayload {
  resourceType: ProjectResourceTypeValue;
  employeePublicId?: string | null;
  fixedAssetPublicId?: string | null;
  resourceName?: string | null;
  allocationPercentage: number;
  capacity?: number | null;
  startDate: string;
  endDate?: string | null;
}

export interface ProjectResourceAllocationUpdatePayload {
  resourceType: ProjectResourceTypeValue;
  employeePublicId?: string | null;
  fixedAssetPublicId?: string | null;
  resourceName?: string | null;
  allocationPercentage: number;
  capacity?: number | null;
  startDate: string;
  endDate?: string | null;
}

/** `GET /api/projects/resource-capacity-planning` */
export interface ProjectResourceCapacityPlanningQuery {
  branchPublicId?: string | null;
  departmentPublicId?: string | null;
  jobTitlePublicId?: string | null;
  search?: string | null;
  fromDate: string;
  toDate: string;
}

export interface ProjectResourceCapacityPlanningEmployeeDto {
  publicId: string;
  nameAr: string;
  nameEn: string;
  departmentNameAr: string | null;
  departmentNameEn: string | null;
  jobTitleNameAr: string | null;
  jobTitleNameEn: string | null;
  totalAllocationPercentage: number;
  isOverAllocated: boolean;
}

export interface ProjectResourceCapacityPlanningProjectDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  billingMethod: ProjectBillingMethodValue;
}

export interface ProjectResourceCapacityPlanningCellDto {
  employeePublicId: string;
  projectPublicId: string;
  allocationPercentage: number;
  allocationPublicId: string | null;
  startDate: string | null;
  endDate: string | null;
}

export interface ProjectResourceCapacityPlanningDto {
  employees: ProjectResourceCapacityPlanningEmployeeDto[];
  projects: ProjectResourceCapacityPlanningProjectDto[];
  cells: ProjectResourceCapacityPlanningCellDto[];
  overAllocatedEmployeeCount: number;
  averageAllocationPercentage: number;
}
