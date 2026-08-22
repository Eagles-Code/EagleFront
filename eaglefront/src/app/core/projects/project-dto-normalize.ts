import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import type {
  ProjectReportColumnDto,
  ProjectReportDto,
  ProjectReportRowDto,
  ProjectReportSummaryCardDto,
} from '../models/project-report.model';
import type {
  ProjectBillingMethodValue,
  ProjectBudgetEquipmentLineDto,
  ProjectBudgetLaborLineDto,
  ProjectBudgetLineDetailDto,
  ProjectBudgetLineListItemDto,
  ProjectBudgetMaterialLineDto,
  ProjectBudgetSubcontractLineDto,
  ProjectDetailedBudgetDto,
  ProjectDetailedBudgetStatusValue,
  ProjectChangeRequestDetailDto,
  ProjectChangeRequestListItemDto,
  ProjectCostCategoryDetailDto,
  ProjectCostCategoryListItemDto,
  ProjectDetailDto,
  ProjectDocumentFolderTreeNodeDto,
  ProjectDocumentListItemDto,
  ProjectDocumentVersionDto,
  ProjectListItemDto,
  ProjectMilestoneDetailDto,
  ProjectMilestoneListItemDto,
  ProjectProgressClaimDetailDto,
  ProjectProgressClaimLineDto,
  ProjectProgressClaimListItemDto,
  ProjectResourceAllocationDetailDto,
  ProjectResourceAllocationListItemDto,
  ProjectResourceCapacityPlanningCellDto,
  ProjectResourceCapacityPlanningDto,
  ProjectResourceCapacityPlanningEmployeeDto,
  ProjectResourceCapacityPlanningProjectDto,
  ProjectRiskDetailDto,
  ProjectRiskListItemDto,
  ProjectStatusValue,
  ProjectSubcontractDetailDto,
  ProjectSubcontractListItemDto,
  ProjectSubcontractSummaryDto,
  ProjectSubcontractValuationDetailDto,
  ProjectSubcontractValuationListItemDto,
  ProjectSummaryDto,
  ProjectTaskDependencyDetailDto,
  ProjectTaskDependencyListItemDto,
  ProjectTaskDetailDto,
  ProjectTaskListItemDto,
  ProjectTemplateListItemDto,
  MyProjectTaskListItemDto,
  MyProjectTimesheetEntryDto,
  MyProjectTimesheetWeekDto,
  ProjectTimesheetApprovalQueueItemDto,
  ProjectTimesheetApprovalSummaryDto,
  ProjectTimesheetDetailDto,
  ProjectTimesheetListItemDto,
  ProjectWorkItemDetailDto,
  ProjectWorkItemTreeNodeDto,
} from '../models/project.model';
import {
  ProjectBillingMethod,
  ProjectChangeRequestStatus,
  ProjectDocumentStatus,
  ProjectDocumentWorkflowStatus,
  ProjectMilestoneType,
  ProjectProgressClaimBillingMethod,
  ProjectResourceType,
  ProjectRiskImpact,
  ProjectRiskProbability,
  ProjectRiskStatus,
  ProjectStatus,
  ProjectSubcontractStatus,
  ProjectTaskDependencyType,
  ProjectTaskPriority,
  ProjectTaskStatus,
  ProjectTimesheetApprovalStatus,
  ProjectWorkItemType,
} from '../models/project.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

const PROJECT_STATUS_BY_NAME: Record<string, ProjectStatusValue> = {
  Draft: ProjectStatus.Draft,
  Active: ProjectStatus.Active,
  OnHold: ProjectStatus.OnHold,
  Completed: ProjectStatus.Completed,
  Closed: ProjectStatus.Closed,
  Cancelled: ProjectStatus.Cancelled,
};

const PROJECT_BILLING_METHOD_BY_NAME: Record<string, ProjectBillingMethodValue> = {
  FixedPrice: ProjectBillingMethod.FixedPrice,
  TimeAndMaterial: ProjectBillingMethod.TimeAndMaterial,
  Milestone: ProjectBillingMethod.Milestone,
  PercentageOfCompletion: ProjectBillingMethod.PercentageOfCompletion,
};

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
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

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function guidField(o: Record<string, unknown>, camel: string, pascal: string): string {
  const raw = strNull(o, camel, pascal);
  if (!raw) {
    return '';
  }
  return normalizeGuidString(raw) || raw;
}

function guidFieldNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = strNull(o, camel, pascal);
  if (!raw) {
    return null;
  }
  return normalizeGuidString(raw) || raw;
}

export function normalizeProjectListItem(raw: unknown): ProjectListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_STATUS_BY_NAME,
      ProjectStatus.Draft,
    ),
    contractValue: num(o, 'contractValue', 'ContractValue', 0),
    completionPercentage: num(o, 'completionPercentage', 'CompletionPercentage', 0),
    plannedStartDate: strNull(o, 'plannedStartDate', 'PlannedStartDate'),
    plannedEndDate: strNull(o, 'plannedEndDate', 'PlannedEndDate'),
    projectManagerNameAr: str(o, 'projectManagerNameAr', 'ProjectManagerNameAr'),
    projectManagerNameEn: str(o, 'projectManagerNameEn', 'ProjectManagerNameEn'),
  };
}

export function normalizeProjectDetail(raw: unknown): ProjectDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    branchPublicId: guidField(o, 'branchPublicId', 'BranchPublicId'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    description: strNull(o, 'description', 'Description'),
    clientPartnerPublicId: guidField(o, 'clientPartnerPublicId', 'ClientPartnerPublicId'),
    projectManagerEmployeePublicId: guidField(
      o,
      'projectManagerEmployeePublicId',
      'ProjectManagerEmployeePublicId',
    ),
    primaryCostCenterPublicId: guidFieldNull(o, 'primaryCostCenterPublicId', 'PrimaryCostCenterPublicId'),
    projectTemplatePublicId: guidFieldNull(o, 'projectTemplatePublicId', 'ProjectTemplatePublicId'),
    billingMethod: parseApiEnum(
      pickField(o, 'billingMethod', 'BillingMethod'),
      PROJECT_BILLING_METHOD_BY_NAME,
      ProjectBillingMethod.FixedPrice,
    ),
    contractValue: num(o, 'contractValue', 'ContractValue', 0),
    currencyPublicId: guidField(o, 'currencyPublicId', 'CurrencyPublicId'),
    plannedStartDate: strNull(o, 'plannedStartDate', 'PlannedStartDate'),
    plannedEndDate: strNull(o, 'plannedEndDate', 'PlannedEndDate'),
    actualStartDate: strNull(o, 'actualStartDate', 'ActualStartDate'),
    actualEndDate: strNull(o, 'actualEndDate', 'ActualEndDate'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_STATUS_BY_NAME,
      ProjectStatus.Draft,
    ),
    completionPercentage: num(o, 'completionPercentage', 'CompletionPercentage', 0),
    createdAt: strNull(o, 'createdAt', 'CreatedAt'),
    updatedAt: strNull(o, 'updatedAt', 'UpdatedAt'),
  };
}

export function normalizeProjectSummary(raw: unknown): ProjectSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    projectCode: str(o, 'projectCode', 'ProjectCode'),
    budgetAmount: num(o, 'budgetAmount', 'BudgetAmount', 0),
    actualAmount: num(o, 'actualAmount', 'ActualAmount', 0),
    committedAmount: num(o, 'committedAmount', 'CommittedAmount', 0),
    remainingAmount: num(o, 'remainingAmount', 'RemainingAmount', 0),
    revenueAmount: num(o, 'revenueAmount', 'RevenueAmount', 0),
    profitAmount: num(o, 'profitAmount', 'ProfitAmount', 0),
    marginPercent: num(o, 'marginPercent', 'MarginPercent', 0),
    completionPercentage: num(o, 'completionPercentage', 'CompletionPercentage', 0),
    estimateAtCompletion: num(o, 'estimateAtCompletion', 'EstimateAtCompletion', 0),
    estimateToComplete: num(o, 'estimateToComplete', 'EstimateToComplete', 0),
    primaryCostCenterPublicId: guidFieldNull(o, 'primaryCostCenterPublicId', 'PrimaryCostCenterPublicId'),
    costCenterBudget: num(o, 'costCenterBudget', 'CostCenterBudget', 0),
    costCenterActual: num(o, 'costCenterActual', 'CostCenterActual', 0),
    costCenterCommitted: num(o, 'costCenterCommitted', 'CostCenterCommitted', 0),
  };
}

export function normalizePagedProjectResult(raw: unknown): PagedResult<ProjectListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeProjectListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeProjectListItem(row)) : [];

  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function extractCreatedProjectPublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
    if (pid) {
      return normalizeGuidString(pid) || pid;
    }
  }
  return '';
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, fallback = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (typeof v === 'boolean') {
    return v;
  }
  if (v === 1 || v === '1' || v === 'true') {
    return true;
  }
  if (v === 0 || v === '0' || v === 'false') {
    return false;
  }
  return fallback;
}

function int(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function normalizeList<T>(raw: unknown, normalizeRow: (row: unknown) => T): T[] {
  if (Array.isArray(raw)) {
    return raw.map(normalizeRow);
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const items = o['items'] ?? o['Items'];
    if (Array.isArray(items)) {
      return items.map(normalizeRow);
    }
  }
  return [];
}

const PROJECT_WORK_ITEM_TYPE_BY_NAME: Record<string, import('../models/project.model').ProjectWorkItemTypeValue> = {
  Phase: 1,
  Deliverable: 2,
  Package: 3,
  TaskGroup: 4,
  MilestoneContainer: 5,
  Sprint: 6,
  Epic: 7,
  UserStory: 8,
  BacklogItem: 9,
};

const PROJECT_TASK_STATUS_BY_NAME: Record<string, import('../models/project.model').ProjectTaskStatusValue> = {
  NotStarted: 1,
  InProgress: 2,
  Completed: 3,
  OnHold: 4,
  Cancelled: 5,
};

const PROJECT_TASK_PRIORITY_BY_NAME: Record<string, import('../models/project.model').ProjectTaskPriorityValue> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

const PROJECT_TASK_DEPENDENCY_TYPE_BY_NAME: Record<
  string,
  import('../models/project.model').ProjectTaskDependencyTypeValue
> = {
  FinishToStart: 1,
  StartToStart: 2,
  FinishToFinish: 3,
  StartToFinish: 4,
};

const PROJECT_MILESTONE_TYPE_BY_NAME: Record<string, import('../models/project.model').ProjectMilestoneTypeValue> = {
  BillingTrigger: 1,
  Approval: 2,
  Completion: 3,
};

const PROJECT_TIMESHEET_APPROVAL_STATUS_BY_NAME: Record<
  string,
  import('../models/project.model').ProjectTimesheetApprovalStatusValue
> = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Rejected: 4,
};

const PROJECT_SUBCONTRACT_STATUS_BY_NAME: Record<
  string,
  import('../models/project.model').ProjectSubcontractStatusValue
> = {
  Draft: 1,
  Active: 2,
  Completed: 3,
  Closed: 4,
  Cancelled: 5,
};

const PROJECT_CHANGE_REQUEST_STATUS_BY_NAME: Record<
  string,
  import('../models/project.model').ProjectChangeRequestStatusValue
> = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Rejected: 4,
  Cancelled: 5,
};

const PROJECT_DOCUMENT_WORKFLOW_STATUS_BY_NAME: Record<
  string,
  import('../models/project.model').ProjectDocumentWorkflowStatusValue
> = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Posted: 4,
  Cancelled: 5,
  Closed: 6,
  UnderDelivery: 7,
};

const PROJECT_PROGRESS_CLAIM_BILLING_METHOD_BY_NAME: Record<
  string,
  import('../models/project.model').ProjectProgressClaimBillingMethodValue
> = {
  Milestone: 1,
  Percentage: 2,
  TimeAndMaterial: 3,
  FixedPrice: 4,
};

const PROJECT_RISK_PROBABILITY_BY_NAME: Record<
  string,
  import('../models/project.model').ProjectRiskProbabilityValue
> = {
  Low: 1,
  Medium: 2,
  High: 3,
  VeryHigh: 4,
};

const PROJECT_RISK_IMPACT_BY_NAME: Record<string, import('../models/project.model').ProjectRiskImpactValue> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

const PROJECT_RISK_STATUS_BY_NAME: Record<string, import('../models/project.model').ProjectRiskStatusValue> = {
  Open: 1,
  Mitigated: 2,
  Closed: 3,
};

const PROJECT_DOCUMENT_STATUS_BY_NAME: Record<string, import('../models/project.model').ProjectDocumentStatusValue> =
  {
    Draft: 1,
    Active: 2,
    Completed: 3,
    Closed: 4,
  };

const PROJECT_RESOURCE_TYPE_BY_NAME: Record<string, import('../models/project.model').ProjectResourceTypeValue> = {
  Employee: 1,
  Equipment: 2,
  Vehicle: 3,
  Machine: 4,
};

export function normalizeProjectWorkItemTreeNode(raw: unknown): ProjectWorkItemTreeNodeDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const childrenRaw = o['children'] ?? o['Children'];
  const children = Array.isArray(childrenRaw)
    ? childrenRaw.map((row) => normalizeProjectWorkItemTreeNode(row))
    : [];
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    parentWorkItemPublicId: guidFieldNull(o, 'parentWorkItemPublicId', 'ParentWorkItemPublicId'),
    workItemType: parseApiEnum(
      pickField(o, 'workItemType', 'WorkItemType'),
      PROJECT_WORK_ITEM_TYPE_BY_NAME,
      ProjectWorkItemType.Phase,
    ),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
    children,
  };
}

export function normalizeProjectWorkItemTreeList(raw: unknown): ProjectWorkItemTreeNodeDto[] {
  return normalizeList(raw, normalizeProjectWorkItemTreeNode);
}

export function normalizeProjectWorkItemDetail(raw: unknown): ProjectWorkItemDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    parentWorkItemPublicId: guidFieldNull(o, 'parentWorkItemPublicId', 'ParentWorkItemPublicId'),
    workItemType: parseApiEnum(
      pickField(o, 'workItemType', 'WorkItemType'),
      PROJECT_WORK_ITEM_TYPE_BY_NAME,
      ProjectWorkItemType.Phase,
    ),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    description: strNull(o, 'description', 'Description'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
  };
}

export function normalizeProjectTaskListItem(raw: unknown): ProjectTaskListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    workItemPublicId: guidField(o, 'workItemPublicId', 'WorkItemPublicId'),
    workItemNameAr: str(o, 'workItemNameAr', 'WorkItemNameAr'),
    workItemNameEn: str(o, 'workItemNameEn', 'WorkItemNameEn'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_TASK_STATUS_BY_NAME,
      ProjectTaskStatus.NotStarted,
    ),
    priority: parseApiEnum(
      pickField(o, 'priority', 'Priority'),
      PROJECT_TASK_PRIORITY_BY_NAME,
      ProjectTaskPriority.Medium,
    ),
    completionPercentage: num(o, 'completionPercentage', 'CompletionPercentage', 0),
    assignedEmployeePublicId: guidFieldNull(o, 'assignedEmployeePublicId', 'AssignedEmployeePublicId'),
    assignedEmployeeNameAr: strNull(o, 'assignedEmployeeNameAr', 'AssignedEmployeeNameAr'),
    assignedEmployeeNameEn: strNull(o, 'assignedEmployeeNameEn', 'AssignedEmployeeNameEn'),
    startDate: strNull(o, 'startDate', 'StartDate'),
    finishDate: strNull(o, 'finishDate', 'FinishDate'),
  };
}

export function normalizeProjectTaskDetail(raw: unknown): ProjectTaskDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    workItemPublicId: guidField(o, 'workItemPublicId', 'WorkItemPublicId'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    description: strNull(o, 'description', 'Description'),
    estimatedHours: num(o, 'estimatedHours', 'EstimatedHours', 0),
    actualHours: num(o, 'actualHours', 'ActualHours', 0),
    estimatedCost: num(o, 'estimatedCost', 'EstimatedCost', 0),
    actualCost: num(o, 'actualCost', 'ActualCost', 0),
    assignedEmployeePublicId: guidFieldNull(o, 'assignedEmployeePublicId', 'AssignedEmployeePublicId'),
    priority: parseApiEnum(
      pickField(o, 'priority', 'Priority'),
      PROJECT_TASK_PRIORITY_BY_NAME,
      ProjectTaskPriority.Medium,
    ),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_TASK_STATUS_BY_NAME,
      ProjectTaskStatus.NotStarted,
    ),
    completionPercentage: num(o, 'completionPercentage', 'CompletionPercentage', 0),
    startDate: strNull(o, 'startDate', 'StartDate'),
    finishDate: strNull(o, 'finishDate', 'FinishDate'),
  };
}

export function normalizeProjectTaskList(raw: unknown): ProjectTaskListItemDto[] {
  return normalizeList(raw, normalizeProjectTaskListItem);
}

export function normalizeMyProjectTaskListItem(raw: unknown): MyProjectTaskListItemDto {
  const base = normalizeProjectTaskListItem(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...base,
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    projectCode: str(o, 'projectCode', 'ProjectCode'),
    projectNameAr: str(o, 'projectNameAr', 'ProjectNameAr'),
    projectNameEn: str(o, 'projectNameEn', 'ProjectNameEn'),
  };
}

export function normalizeMyProjectTaskList(raw: unknown): MyProjectTaskListItemDto[] {
  return normalizeList(raw, normalizeMyProjectTaskListItem);
}

export function normalizeProjectTaskDependencyListItem(raw: unknown): ProjectTaskDependencyListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    predecessorTaskPublicId: guidField(o, 'predecessorTaskPublicId', 'PredecessorTaskPublicId'),
    successorTaskPublicId: guidField(o, 'successorTaskPublicId', 'SuccessorTaskPublicId'),
    dependencyType: parseApiEnum(
      pickField(o, 'dependencyType', 'DependencyType'),
      PROJECT_TASK_DEPENDENCY_TYPE_BY_NAME,
      ProjectTaskDependencyType.FinishToStart,
    ),
    leadLagDays: int(o, 'leadLagDays', 'LeadLagDays', 0),
  };
}

export function normalizeProjectTaskDependencyDetail(raw: unknown): ProjectTaskDependencyDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    predecessorTaskPublicId: guidField(o, 'predecessorTaskPublicId', 'PredecessorTaskPublicId'),
    successorTaskPublicId: guidField(o, 'successorTaskPublicId', 'SuccessorTaskPublicId'),
    dependencyType: parseApiEnum(
      pickField(o, 'dependencyType', 'DependencyType'),
      PROJECT_TASK_DEPENDENCY_TYPE_BY_NAME,
      ProjectTaskDependencyType.FinishToStart,
    ),
    leadLagDays: int(o, 'leadLagDays', 'LeadLagDays', 0),
  };
}

export function normalizeProjectTaskDependencyList(raw: unknown): ProjectTaskDependencyListItemDto[] {
  return normalizeList(raw, normalizeProjectTaskDependencyListItem);
}

export function normalizeProjectMilestoneListItem(raw: unknown): ProjectMilestoneListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    milestoneType: parseApiEnum(
      pickField(o, 'milestoneType', 'MilestoneType'),
      PROJECT_MILESTONE_TYPE_BY_NAME,
      ProjectMilestoneType.Completion,
    ),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    dueDate: strNull(o, 'dueDate', 'DueDate'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
    isCompleted: bool(o, 'isCompleted', 'IsCompleted'),
  };
}

export function normalizeProjectMilestoneDetail(raw: unknown): ProjectMilestoneDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    milestoneType: parseApiEnum(
      pickField(o, 'milestoneType', 'MilestoneType'),
      PROJECT_MILESTONE_TYPE_BY_NAME,
      ProjectMilestoneType.Completion,
    ),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    description: strNull(o, 'description', 'Description'),
    dueDate: strNull(o, 'dueDate', 'DueDate'),
    billingPercentage: numNull(o, 'billingPercentage', 'BillingPercentage'),
    billingAmount: numNull(o, 'billingAmount', 'BillingAmount'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
    isCompleted: bool(o, 'isCompleted', 'IsCompleted'),
  };
}

export function normalizeProjectMilestoneList(raw: unknown): ProjectMilestoneListItemDto[] {
  return normalizeList(raw, normalizeProjectMilestoneListItem);
}

export function normalizeProjectBudgetLineListItem(raw: unknown): ProjectBudgetLineListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    costCategoryPublicId: guidField(o, 'costCategoryPublicId', 'CostCategoryPublicId'),
    costCategoryCode: str(o, 'costCategoryCode', 'CostCategoryCode'),
    plannedAmount: num(o, 'plannedAmount', 'PlannedAmount', 0),
    actualAmount: num(o, 'actualAmount', 'ActualAmount', 0),
    committedAmount: num(o, 'committedAmount', 'CommittedAmount', 0),
  };
}

export function normalizeProjectBudgetLineDetail(raw: unknown): ProjectBudgetLineDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    costCategoryPublicId: guidField(o, 'costCategoryPublicId', 'CostCategoryPublicId'),
    costCategoryCode: str(o, 'costCategoryCode', 'CostCategoryCode'),
    description: strNull(o, 'description', 'Description'),
    plannedAmount: num(o, 'plannedAmount', 'PlannedAmount', 0),
    actualAmount: num(o, 'actualAmount', 'ActualAmount', 0),
    committedAmount: num(o, 'committedAmount', 'CommittedAmount', 0),
  };
}

export function normalizeProjectBudgetLineList(raw: unknown): ProjectBudgetLineListItemDto[] {
  return normalizeList(raw, normalizeProjectBudgetLineListItem);
}

function normalizeProjectBudgetLaborLine(raw: unknown): ProjectBudgetLaborLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = guidField(o, 'publicId', 'PublicId');
  return {
    publicId: publicId || null,
    description: str(o, 'description', 'Description'),
    headCount: num(o, 'headCount', 'HeadCount', 0),
    durationDays: num(o, 'durationDays', 'DurationDays', 0),
    dailyCost: num(o, 'dailyCost', 'DailyCost', 0),
    totalAmount: num(o, 'totalAmount', 'TotalAmount', 0),
    sortOrder: num(o, 'sortOrder', 'SortOrder', 0),
  };
}

function normalizeProjectBudgetMaterialLine(raw: unknown): ProjectBudgetMaterialLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = guidField(o, 'publicId', 'PublicId');
  return {
    publicId: publicId || null,
    description: str(o, 'description', 'Description'),
    unit: str(o, 'unit', 'Unit'),
    quantity: num(o, 'quantity', 'Quantity', 0),
    unitPrice: num(o, 'unitPrice', 'UnitPrice', 0),
    totalAmount: num(o, 'totalAmount', 'TotalAmount', 0),
    sortOrder: num(o, 'sortOrder', 'SortOrder', 0),
  };
}

function normalizeProjectBudgetSubcontractLine(raw: unknown): ProjectBudgetSubcontractLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = guidField(o, 'publicId', 'PublicId');
  return {
    publicId: publicId || null,
    serviceType: str(o, 'serviceType', 'ServiceType'),
    supplierPartnerPublicId: guidField(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId'),
    supplierPartnerNameAr: strNull(o, 'supplierPartnerNameAr', 'SupplierPartnerNameAr'),
    supplierPartnerNameEn: strNull(o, 'supplierPartnerNameEn', 'SupplierPartnerNameEn'),
    contractValue: num(o, 'contractValue', 'ContractValue', 0),
    sortOrder: num(o, 'sortOrder', 'SortOrder', 0),
  };
}

function normalizeProjectBudgetEquipmentLine(raw: unknown): ProjectBudgetEquipmentLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = guidField(o, 'publicId', 'PublicId');
  return {
    publicId: publicId || null,
    description: str(o, 'description', 'Description'),
    rentalDays: num(o, 'rentalDays', 'RentalDays', 0),
    dailyRate: num(o, 'dailyRate', 'DailyRate', 0),
    totalAmount: num(o, 'totalAmount', 'TotalAmount', 0),
    sortOrder: num(o, 'sortOrder', 'SortOrder', 0),
  };
}

export function normalizeProjectDetailedBudget(raw: unknown): ProjectDetailedBudgetDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = guidField(o, 'publicId', 'PublicId');
  const expectedStartDate = strNull(o, 'expectedStartDate', 'ExpectedStartDate');
  return {
    publicId: publicId || null,
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    status: num(o, 'status', 'Status', 1) as ProjectDetailedBudgetStatusValue,
    targetProfitPercent: num(o, 'targetProfitPercent', 'TargetProfitPercent', 0),
    contingencyPercent: num(o, 'contingencyPercent', 'ContingencyPercent', 5),
    recommendedContingencyPercent: num(o, 'recommendedContingencyPercent', 'RecommendedContingencyPercent', 5),
    expectedStartDate,
    totalEstimatedAmount: num(o, 'totalEstimatedAmount', 'TotalEstimatedAmount', 0),
    finalAmount: num(o, 'finalAmount', 'FinalAmount', 0),
    laborTotal: num(o, 'laborTotal', 'LaborTotal', 0),
    materialsTotal: num(o, 'materialsTotal', 'MaterialsTotal', 0),
    subcontractTotal: num(o, 'subcontractTotal', 'SubcontractTotal', 0),
    equipmentTotal: num(o, 'equipmentTotal', 'EquipmentTotal', 0),
    laborLines: normalizeList(o['laborLines'] ?? o['LaborLines'], normalizeProjectBudgetLaborLine),
    materialLines: normalizeList(o['materialLines'] ?? o['MaterialLines'], normalizeProjectBudgetMaterialLine),
    subcontractLines: normalizeList(
      o['subcontractLines'] ?? o['SubcontractLines'],
      normalizeProjectBudgetSubcontractLine,
    ),
    equipmentLines: normalizeList(o['equipmentLines'] ?? o['EquipmentLines'], normalizeProjectBudgetEquipmentLine),
  };
}

export function normalizeProjectTimesheetListItem(raw: unknown): ProjectTimesheetListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    taskPublicId: guidField(o, 'taskPublicId', 'TaskPublicId'),
    employeePublicId: guidField(o, 'employeePublicId', 'EmployeePublicId'),
    workDate: str(o, 'workDate', 'WorkDate'),
    hours: num(o, 'hours', 'Hours', 0),
    approvalStatus: parseApiEnum(
      pickField(o, 'approvalStatus', 'ApprovalStatus'),
      PROJECT_TIMESHEET_APPROVAL_STATUS_BY_NAME,
      ProjectTimesheetApprovalStatus.Draft,
    ),
  };
}

export function normalizeProjectTimesheetDetail(raw: unknown): ProjectTimesheetDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    taskPublicId: guidField(o, 'taskPublicId', 'TaskPublicId'),
    employeePublicId: guidField(o, 'employeePublicId', 'EmployeePublicId'),
    activity: strNull(o, 'activity', 'Activity'),
    workDate: str(o, 'workDate', 'WorkDate'),
    hours: num(o, 'hours', 'Hours', 0),
    overtimeHours: num(o, 'overtimeHours', 'OvertimeHours', 0),
    costRate: num(o, 'costRate', 'CostRate', 0),
    billingRate: num(o, 'billingRate', 'BillingRate', 0),
    isBillable: bool(o, 'isBillable', 'IsBillable'),
    approvalStatus: parseApiEnum(
      pickField(o, 'approvalStatus', 'ApprovalStatus'),
      PROJECT_TIMESHEET_APPROVAL_STATUS_BY_NAME,
      ProjectTimesheetApprovalStatus.Draft,
    ),
    comments: strNull(o, 'comments', 'Comments'),
  };
}

export function normalizeProjectTimesheetList(raw: unknown): ProjectTimesheetListItemDto[] {
  return normalizeList(raw, normalizeProjectTimesheetListItem);
}

export function normalizeProjectTimesheetApprovalQueueItem(raw: unknown): ProjectTimesheetApprovalQueueItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    projectCode: str(o, 'projectCode', 'ProjectCode'),
    projectNameAr: str(o, 'projectNameAr', 'ProjectNameAr'),
    projectNameEn: str(o, 'projectNameEn', 'ProjectNameEn'),
    taskPublicId: guidField(o, 'taskPublicId', 'TaskPublicId'),
    taskNameAr: str(o, 'taskNameAr', 'TaskNameAr'),
    taskNameEn: str(o, 'taskNameEn', 'TaskNameEn'),
    employeePublicId: guidField(o, 'employeePublicId', 'EmployeePublicId'),
    employeeNameAr: str(o, 'employeeNameAr', 'EmployeeNameAr'),
    employeeNameEn: str(o, 'employeeNameEn', 'EmployeeNameEn'),
    jobTitleAr: strNull(o, 'jobTitleAr', 'JobTitleAr'),
    jobTitleEn: strNull(o, 'jobTitleEn', 'JobTitleEn'),
    workDate: str(o, 'workDate', 'WorkDate'),
    hours: num(o, 'hours', 'Hours', 0),
    overtimeHours: num(o, 'overtimeHours', 'OvertimeHours', 0),
    activity: strNull(o, 'activity', 'Activity'),
    comments: strNull(o, 'comments', 'Comments'),
    approvalStatus: parseApiEnum(
      pickField(o, 'approvalStatus', 'ApprovalStatus'),
      PROJECT_TIMESHEET_APPROVAL_STATUS_BY_NAME,
      ProjectTimesheetApprovalStatus.Draft,
    ),
  };
}

export function normalizeProjectTimesheetApprovalQueue(raw: unknown): ProjectTimesheetApprovalQueueItemDto[] {
  return normalizeList(raw, normalizeProjectTimesheetApprovalQueueItem);
}

export function normalizeProjectTimesheetApprovalSummary(raw: unknown): ProjectTimesheetApprovalSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    pendingHours: num(o, 'pendingHours', 'PendingHours', 0),
    pendingEmployees: int(o, 'pendingEmployees', 'PendingEmployees', 0),
    averageHoursPerRecord: num(o, 'averageHoursPerRecord', 'AverageHoursPerRecord', 0),
  };
}

export function normalizeMyProjectTimesheetEntry(raw: unknown): MyProjectTimesheetEntryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    projectCode: str(o, 'projectCode', 'ProjectCode'),
    projectNameAr: str(o, 'projectNameAr', 'ProjectNameAr'),
    projectNameEn: str(o, 'projectNameEn', 'ProjectNameEn'),
    taskPublicId: guidField(o, 'taskPublicId', 'TaskPublicId'),
    taskNameAr: str(o, 'taskNameAr', 'TaskNameAr'),
    taskNameEn: str(o, 'taskNameEn', 'TaskNameEn'),
    workDate: str(o, 'workDate', 'WorkDate'),
    hours: num(o, 'hours', 'Hours', 0),
    approvalStatus: parseApiEnum(
      pickField(o, 'approvalStatus', 'ApprovalStatus'),
      PROJECT_TIMESHEET_APPROVAL_STATUS_BY_NAME,
      ProjectTimesheetApprovalStatus.Draft,
    ),
  };
}

export function normalizeMyProjectTimesheetWeek(raw: unknown): MyProjectTimesheetWeekDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const employeeRaw = pickField(o, 'employeePublicId', 'EmployeePublicId');
  return {
    employeePublicId: employeeRaw ? normalizeGuidString(String(employeeRaw)) : null,
    weekStart: str(o, 'weekStart', 'WeekStart'),
    weekEnd: str(o, 'weekEnd', 'WeekEnd'),
    entries: normalizeList(pickField(o, 'entries', 'Entries'), normalizeMyProjectTimesheetEntry),
  };
}

export function normalizeProjectSubcontractListItem(raw: unknown): ProjectSubcontractListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    supplierPartnerPublicId: guidField(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId'),
    supplierCode: str(o, 'supplierCode', 'SupplierCode'),
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    contractValue: num(o, 'contractValue', 'ContractValue', 0),
    startDate: strNull(o, 'startDate', 'StartDate'),
    endDate: strNull(o, 'endDate', 'EndDate'),
    paymentTerms: strNull(o, 'paymentTerms', 'PaymentTerms'),
    description: strNull(o, 'description', 'Description'),
    createdAt: strNull(o, 'createdAt', 'CreatedAt'),
    billedAmount: num(o, 'billedAmount', 'BilledAmount', 0),
    compliancePercent: num(o, 'compliancePercent', 'CompliancePercent', 0),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_SUBCONTRACT_STATUS_BY_NAME,
      ProjectSubcontractStatus.Draft,
    ),
  };
}

export function normalizeProjectSubcontractDetail(raw: unknown): ProjectSubcontractDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    supplierPartnerPublicId: guidField(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId'),
    contractValue: num(o, 'contractValue', 'ContractValue', 0),
    retentionPercentage: num(o, 'retentionPercentage', 'RetentionPercentage', 0),
    retentionReleaseDate: strNull(o, 'retentionReleaseDate', 'RetentionReleaseDate'),
    startDate: strNull(o, 'startDate', 'StartDate'),
    endDate: strNull(o, 'endDate', 'EndDate'),
    paymentTerms: strNull(o, 'paymentTerms', 'PaymentTerms'),
    description: strNull(o, 'description', 'Description'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_SUBCONTRACT_STATUS_BY_NAME,
      ProjectSubcontractStatus.Draft,
    ),
  };
}

export function normalizeProjectSubcontractSummary(raw: unknown): ProjectSubcontractSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalCount: num(o, 'totalCount', 'TotalCount', 0),
    totalContractValue: num(o, 'totalContractValue', 'TotalContractValue', 0),
    draftCount: num(o, 'draftCount', 'DraftCount', 0),
    activeSupplierCount: num(o, 'activeSupplierCount', 'ActiveSupplierCount', 0),
    committedPercent: num(o, 'committedPercent', 'CommittedPercent', 0),
  };
}

export function normalizeProjectSubcontractList(raw: unknown): ProjectSubcontractListItemDto[] {
  return normalizeList(raw, normalizeProjectSubcontractListItem);
}

export function normalizeProjectSubcontractValuationListItem(
  raw: unknown,
): ProjectSubcontractValuationListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    agreementPublicId: guidField(o, 'agreementPublicId', 'AgreementPublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    valuationDate: str(o, 'valuationDate', 'ValuationDate'),
    grossAmount: num(o, 'grossAmount', 'GrossAmount', 0),
    retentionAmount: num(o, 'retentionAmount', 'RetentionAmount', 0),
    netAmount: num(o, 'netAmount', 'NetAmount', 0),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_DOCUMENT_WORKFLOW_STATUS_BY_NAME,
      ProjectDocumentWorkflowStatus.Draft,
    ),
  };
}

export function normalizeProjectSubcontractValuationDetail(
  raw: unknown,
): ProjectSubcontractValuationDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    agreementPublicId: guidField(o, 'agreementPublicId', 'AgreementPublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    valuationDate: str(o, 'valuationDate', 'ValuationDate'),
    grossAmount: num(o, 'grossAmount', 'GrossAmount', 0),
    retentionAmount: num(o, 'retentionAmount', 'RetentionAmount', 0),
    netAmount: num(o, 'netAmount', 'NetAmount', 0),
    description: strNull(o, 'description', 'Description'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_DOCUMENT_WORKFLOW_STATUS_BY_NAME,
      ProjectDocumentWorkflowStatus.Draft,
    ),
  };
}

export function normalizeProjectSubcontractValuationList(
  raw: unknown,
): ProjectSubcontractValuationListItemDto[] {
  return normalizeList(raw, normalizeProjectSubcontractValuationListItem);
}

export function normalizeProjectChangeRequestListItem(raw: unknown): ProjectChangeRequestListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    title: str(o, 'title', 'Title'),
    financialImpact: numNull(o, 'financialImpact', 'FinancialImpact'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_CHANGE_REQUEST_STATUS_BY_NAME,
      ProjectChangeRequestStatus.Draft,
    ),
  };
}

export function normalizeProjectChangeRequestDetail(raw: unknown): ProjectChangeRequestDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    title: str(o, 'title', 'Title'),
    description: strNull(o, 'description', 'Description'),
    financialImpact: numNull(o, 'financialImpact', 'FinancialImpact'),
    scheduleImpactDays: (() => {
      const v = o['scheduleImpactDays'] ?? o['ScheduleImpactDays'];
      if (v === null || v === undefined || v === '') {
        return null;
      }
      const n = typeof v === 'number' ? v : Number(v);
      return Number.isFinite(n) ? Math.trunc(n) : null;
    })(),
    riskImpact: strNull(o, 'riskImpact', 'RiskImpact'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_CHANGE_REQUEST_STATUS_BY_NAME,
      ProjectChangeRequestStatus.Draft,
    ),
  };
}

export function normalizeProjectChangeRequestList(raw: unknown): ProjectChangeRequestListItemDto[] {
  return normalizeList(raw, normalizeProjectChangeRequestListItem);
}

export function normalizeProjectProgressClaimLine(raw: unknown): ProjectProgressClaimLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    milestonePublicId: guidFieldNull(o, 'milestonePublicId', 'MilestonePublicId'),
    description: str(o, 'description', 'Description'),
    amount: num(o, 'amount', 'Amount', 0),
    percentage: numNull(o, 'percentage', 'Percentage'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
  };
}

export function normalizeProjectProgressClaimListItem(raw: unknown): ProjectProgressClaimListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    billingMethod: parseApiEnum(
      pickField(o, 'billingMethod', 'BillingMethod'),
      PROJECT_PROGRESS_CLAIM_BILLING_METHOD_BY_NAME,
      ProjectProgressClaimBillingMethod.Percentage,
    ),
    claimDate: str(o, 'claimDate', 'ClaimDate'),
    claimAmount: num(o, 'claimAmount', 'ClaimAmount', 0),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_DOCUMENT_WORKFLOW_STATUS_BY_NAME,
      ProjectDocumentWorkflowStatus.Draft,
    ),
  };
}

export function normalizeProjectProgressClaimDetail(raw: unknown): ProjectProgressClaimDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    billingMethod: parseApiEnum(
      pickField(o, 'billingMethod', 'BillingMethod'),
      PROJECT_PROGRESS_CLAIM_BILLING_METHOD_BY_NAME,
      ProjectProgressClaimBillingMethod.Percentage,
    ),
    claimDate: str(o, 'claimDate', 'ClaimDate'),
    claimAmount: num(o, 'claimAmount', 'ClaimAmount', 0),
    claimPercentage: numNull(o, 'claimPercentage', 'ClaimPercentage'),
    description: strNull(o, 'description', 'Description'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_DOCUMENT_WORKFLOW_STATUS_BY_NAME,
      ProjectDocumentWorkflowStatus.Draft,
    ),
    linkedSalesInvoicePublicId: guidFieldNull(o, 'linkedSalesInvoicePublicId', 'LinkedSalesInvoicePublicId'),
    lines: Array.isArray(linesRaw) ? linesRaw.map(normalizeProjectProgressClaimLine) : [],
  };
}

export function normalizeProjectProgressClaimList(raw: unknown): ProjectProgressClaimListItemDto[] {
  return normalizeList(raw, normalizeProjectProgressClaimListItem);
}

export function normalizeProjectRiskListItem(raw: unknown): ProjectRiskListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    title: str(o, 'title', 'Title'),
    probability: parseApiEnum(
      pickField(o, 'probability', 'Probability'),
      PROJECT_RISK_PROBABILITY_BY_NAME,
      ProjectRiskProbability.Medium,
    ),
    impact: parseApiEnum(
      pickField(o, 'impact', 'Impact'),
      PROJECT_RISK_IMPACT_BY_NAME,
      ProjectRiskImpact.Medium,
    ),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_RISK_STATUS_BY_NAME,
      ProjectRiskStatus.Open,
    ),
  };
}

export function normalizeProjectRiskDetail(raw: unknown): ProjectRiskDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    title: str(o, 'title', 'Title'),
    description: strNull(o, 'description', 'Description'),
    probability: parseApiEnum(
      pickField(o, 'probability', 'Probability'),
      PROJECT_RISK_PROBABILITY_BY_NAME,
      ProjectRiskProbability.Medium,
    ),
    impact: parseApiEnum(
      pickField(o, 'impact', 'Impact'),
      PROJECT_RISK_IMPACT_BY_NAME,
      ProjectRiskImpact.Medium,
    ),
    ownerEmployeePublicId: guidFieldNull(o, 'ownerEmployeePublicId', 'OwnerEmployeePublicId'),
    mitigation: strNull(o, 'mitigation', 'Mitigation'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_RISK_STATUS_BY_NAME,
      ProjectRiskStatus.Open,
    ),
  };
}

export function normalizeProjectRiskList(raw: unknown): ProjectRiskListItemDto[] {
  return normalizeList(raw, normalizeProjectRiskListItem);
}

export function normalizeProjectDocumentFolderTreeNode(raw: unknown): ProjectDocumentFolderTreeNodeDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const childrenRaw = o['children'] ?? o['Children'];
  const children = Array.isArray(childrenRaw)
    ? childrenRaw.map((row) => normalizeProjectDocumentFolderTreeNode(row))
    : [];
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    parentFolderPublicId: guidFieldNull(o, 'parentFolderPublicId', 'ParentFolderPublicId'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
    children,
  };
}

export function normalizeProjectDocumentFolderTreeList(raw: unknown): ProjectDocumentFolderTreeNodeDto[] {
  return normalizeList(raw, normalizeProjectDocumentFolderTreeNode);
}

export function normalizeProjectDocumentListItem(raw: unknown): ProjectDocumentListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    folderPublicId: guidFieldNull(o, 'folderPublicId', 'FolderPublicId'),
    name: str(o, 'name', 'Name'),
    status: parseApiEnum(
      pickField(o, 'status', 'Status'),
      PROJECT_DOCUMENT_STATUS_BY_NAME,
      ProjectDocumentStatus.Active,
    ),
    currentVersionNumber: int(o, 'currentVersionNumber', 'CurrentVersionNumber', 0),
    currentVersionPublicId: guidFieldNull(o, 'currentVersionPublicId', 'CurrentVersionPublicId'),
    fileName: strNull(o, 'fileName', 'FileName'),
    fileSize: numNull(o, 'fileSize', 'FileSize'),
    uploadedAt: strNull(o, 'uploadedAt', 'UploadedAt'),
    uploadedByNameAr: strNull(o, 'uploadedByNameAr', 'UploadedByNameAr'),
    uploadedByNameEn: strNull(o, 'uploadedByNameEn', 'UploadedByNameEn'),
  };
}

export function normalizeProjectDocumentList(raw: unknown): ProjectDocumentListItemDto[] {
  return normalizeList(raw, normalizeProjectDocumentListItem);
}

export function normalizeProjectDocumentVersion(raw: unknown): ProjectDocumentVersionDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    documentPublicId: guidField(o, 'documentPublicId', 'DocumentPublicId'),
    versionNumber: int(o, 'versionNumber', 'VersionNumber', 0),
    isCurrent: bool(o, 'isCurrent', 'IsCurrent'),
    fileName: str(o, 'fileName', 'FileName'),
    fileSize: num(o, 'fileSize', 'FileSize', 0),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
    uploadedByNameAr: strNull(o, 'uploadedByNameAr', 'UploadedByNameAr'),
    uploadedByNameEn: strNull(o, 'uploadedByNameEn', 'UploadedByNameEn'),
  };
}

export function normalizeProjectDocumentVersionList(raw: unknown): ProjectDocumentVersionDto[] {
  return normalizeList(raw, normalizeProjectDocumentVersion);
}

export function normalizeProjectCostCategoryListItem(raw: unknown): ProjectCostCategoryListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeProjectCostCategoryDetail(raw: unknown): ProjectCostCategoryDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizePagedProjectCostCategoryResult(
  raw: unknown,
): PagedResult<ProjectCostCategoryListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeProjectCostCategoryListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems)
    ? rawItems.map((row) => normalizeProjectCostCategoryListItem(row))
    : [];

  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizeProjectResourceAllocationListItem(raw: unknown): ProjectResourceAllocationListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    resourceType: parseApiEnum(
      pickField(o, 'resourceType', 'ResourceType'),
      PROJECT_RESOURCE_TYPE_BY_NAME,
      ProjectResourceType.Employee,
    ),
    employeePublicId: guidFieldNull(o, 'employeePublicId', 'EmployeePublicId'),
    resourceName: strNull(o, 'resourceName', 'ResourceName'),
    allocationPercentage: num(o, 'allocationPercentage', 'AllocationPercentage', 0),
    startDate: str(o, 'startDate', 'StartDate'),
    endDate: strNull(o, 'endDate', 'EndDate'),
  };
}

export function normalizeProjectResourceAllocationDetail(raw: unknown): ProjectResourceAllocationDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    resourceType: parseApiEnum(
      pickField(o, 'resourceType', 'ResourceType'),
      PROJECT_RESOURCE_TYPE_BY_NAME,
      ProjectResourceType.Employee,
    ),
    employeePublicId: guidFieldNull(o, 'employeePublicId', 'EmployeePublicId'),
    fixedAssetPublicId: guidFieldNull(o, 'fixedAssetPublicId', 'FixedAssetPublicId'),
    resourceName: strNull(o, 'resourceName', 'ResourceName'),
    allocationPercentage: num(o, 'allocationPercentage', 'AllocationPercentage', 0),
    capacity: numNull(o, 'capacity', 'Capacity'),
    startDate: str(o, 'startDate', 'StartDate'),
    endDate: strNull(o, 'endDate', 'EndDate'),
  };
}

export function normalizeProjectResourceAllocationList(raw: unknown): ProjectResourceAllocationListItemDto[] {
  return normalizeList(raw, normalizeProjectResourceAllocationListItem);
}

export function normalizeProjectResourceCapacityPlanningEmployee(
  raw: unknown,
): ProjectResourceCapacityPlanningEmployeeDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    departmentNameAr: strNull(o, 'departmentNameAr', 'DepartmentNameAr'),
    departmentNameEn: strNull(o, 'departmentNameEn', 'DepartmentNameEn'),
    jobTitleNameAr: strNull(o, 'jobTitleNameAr', 'JobTitleNameAr'),
    jobTitleNameEn: strNull(o, 'jobTitleNameEn', 'JobTitleNameEn'),
    totalAllocationPercentage: num(o, 'totalAllocationPercentage', 'TotalAllocationPercentage', 0),
    isOverAllocated: bool(o, 'isOverAllocated', 'IsOverAllocated', false),
  };
}

export function normalizeProjectResourceCapacityPlanningProject(
  raw: unknown,
): ProjectResourceCapacityPlanningProjectDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    billingMethod: parseApiEnum(
      pickField(o, 'billingMethod', 'BillingMethod'),
      PROJECT_BILLING_METHOD_BY_NAME,
      ProjectBillingMethod.FixedPrice,
    ),
  };
}

export function normalizeProjectResourceCapacityPlanningCell(
  raw: unknown,
): ProjectResourceCapacityPlanningCellDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    employeePublicId: guidField(o, 'employeePublicId', 'EmployeePublicId'),
    projectPublicId: guidField(o, 'projectPublicId', 'ProjectPublicId'),
    allocationPercentage: num(o, 'allocationPercentage', 'AllocationPercentage', 0),
    allocationPublicId: strNull(o, 'allocationPublicId', 'AllocationPublicId'),
    startDate: strNull(o, 'startDate', 'StartDate'),
    endDate: strNull(o, 'endDate', 'EndDate'),
  };
}

export function normalizeProjectResourceCapacityPlanning(raw: unknown): ProjectResourceCapacityPlanningDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const employeesRaw = o['employees'] ?? o['Employees'];
  const projectsRaw = o['projects'] ?? o['Projects'];
  const cellsRaw = o['cells'] ?? o['Cells'];
  return {
    employees: Array.isArray(employeesRaw)
      ? employeesRaw.map((row) => normalizeProjectResourceCapacityPlanningEmployee(row))
      : [],
    projects: Array.isArray(projectsRaw)
      ? projectsRaw.map((row) => normalizeProjectResourceCapacityPlanningProject(row))
      : [],
    cells: Array.isArray(cellsRaw)
      ? cellsRaw.map((row) => normalizeProjectResourceCapacityPlanningCell(row))
      : [],
    overAllocatedEmployeeCount: int(o, 'overAllocatedEmployeeCount', 'OverAllocatedEmployeeCount', 0),
    averageAllocationPercentage: num(o, 'averageAllocationPercentage', 'AverageAllocationPercentage', 0),
  };
}

function normalizeProjectReportColumn(raw: unknown): ProjectReportColumnDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    key: str(o, 'key', 'Key'),
    header: str(o, 'header', 'Header'),
    align: strNull(o, 'align', 'Align') ?? 'start',
    order: num(o, 'order', 'Order', 0),
    visible: bool(o, 'visible', 'Visible', true),
    format: strNull(o, 'format', 'Format') ?? 'text',
  };
}

function normalizeProjectReportRow(raw: unknown): ProjectReportRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const cellsRaw = pickField(o, 'cells', 'Cells');
  const cells = Array.isArray(cellsRaw) ? cellsRaw.map((c) => String(c ?? '')) : [];
  return { cells };
}

function normalizeProjectReportSummaryCard(raw: unknown): ProjectReportSummaryCardDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    label: str(o, 'label', 'Label'),
    value: str(o, 'value', 'Value'),
  };
}

export function normalizeProjectReport(raw: unknown): ProjectReportDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    title: str(o, 'title', 'Title'),
    columns: normalizeList(pickField(o, 'columns', 'Columns'), normalizeProjectReportColumn),
    rows: normalizeList(pickField(o, 'rows', 'Rows'), normalizeProjectReportRow),
    summaryCards: normalizeList(pickField(o, 'summaryCards', 'SummaryCards'), normalizeProjectReportSummaryCard),
  };
}

function normalizeProjectTemplateListItem(raw: unknown): ProjectTemplateListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guidField(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    defaultBillingMethod: int(o, 'defaultBillingMethod', 'DefaultBillingMethod', 0) as ProjectTemplateListItemDto['defaultBillingMethod'],
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizePagedProjectTemplateResult(
  raw: unknown,
): PagedResult<ProjectTemplateListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeProjectTemplateListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems)
    ? rawItems.map((row) => normalizeProjectTemplateListItem(row))
    : [];

  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}
