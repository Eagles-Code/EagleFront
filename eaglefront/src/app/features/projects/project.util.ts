import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import type { LocaleId } from '../../core/i18n/locale.util';
import type {
  ProjectListItemDto,
  ProjectStatusValue,
  ProjectWorkItemTypeValue,
  ProjectTaskStatusValue,
  ProjectTaskPriorityValue,
  ProjectMilestoneTypeValue,
  ProjectTimesheetApprovalStatusValue,
  ProjectSubcontractStatusValue,
  ProjectChangeRequestStatusValue,
  ProjectDocumentWorkflowStatusValue,
  ProjectProgressClaimBillingMethodValue,
  ProjectRiskProbabilityValue,
  ProjectRiskImpactValue,
  ProjectRiskStatusValue,
  ProjectDocumentStatusValue,
  ProjectResourceTypeValue,
} from '../../core/models/project.model';
import {
  ProjectStatus,
  ProjectWorkItemType,
  ProjectTaskStatus,
  ProjectTaskPriority,
  ProjectMilestoneType,
  ProjectTimesheetApprovalStatus,
  ProjectSubcontractStatus,
  ProjectChangeRequestStatus,
  ProjectDocumentWorkflowStatus,
  ProjectProgressClaimBillingMethod,
  ProjectRiskProbability,
  ProjectRiskImpact,
  ProjectRiskStatus,
  ProjectDocumentStatus,
  ProjectResourceType,
} from '../../core/models/project.model';
import { resolveApiError } from '../../core/api/resolve-api-error.util';

export type ProjectHealth = 'healthy' | 'warning' | 'danger';

export function projectDisplayName(item: ProjectListItemDto, lang: LocaleId): string {
  if (lang === 'en') {
    return item.nameEn?.trim() || item.nameAr?.trim() || item.code;
  }
  return item.nameAr?.trim() || item.nameEn?.trim() || item.code;
}

export function projectManagerDisplayName(item: ProjectListItemDto, lang: LocaleId): string {
  const nameAr = item.projectManagerNameAr?.trim();
  const nameEn = item.projectManagerNameEn?.trim();
  if (lang === 'en') {
    return nameEn || nameAr || '';
  }
  return nameAr || nameEn || '';
}

export function projectStatusLabel(status: ProjectStatusValue, i18n: I18nService): string {
  switch (status) {
    case ProjectStatus.Draft:
      return i18n.translate('projectManagement.statusDraft');
    case ProjectStatus.Active:
      return i18n.translate('projectManagement.statusActive');
    case ProjectStatus.OnHold:
      return i18n.translate('projectManagement.statusOnHold');
    case ProjectStatus.Completed:
      return i18n.translate('projectManagement.statusCompleted');
    case ProjectStatus.Closed:
      return i18n.translate('projectManagement.statusClosed');
    case ProjectStatus.Cancelled:
      return i18n.translate('projectManagement.statusCancelled');
    default:
      return '—';
  }
}

export function projectHealthLabel(health: ProjectHealth, i18n: I18nService): string {
  switch (health) {
    case 'healthy':
      return i18n.translate('projectManagement.healthHealthy');
    case 'warning':
      return i18n.translate('projectManagement.healthWarning');
    case 'danger':
      return i18n.translate('projectManagement.healthDanger');
    default:
      return '—';
  }
}

export function computeTimelineElapsedPercent(
  start: string | null | undefined,
  end: string | null | undefined,
): number | null {
  if (!start || !end) {
    return null;
  }
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null;
  }
  const now = Date.now();
  if (now <= startMs) {
    return 0;
  }
  if (now >= endMs) {
    return 100;
  }
  return ((now - startMs) / (endMs - startMs)) * 100;
}

export function deriveProjectHealth(
  completionPct: number,
  timelinePct: number | null,
  status: ProjectStatusValue,
): ProjectHealth {
  if (status === ProjectStatus.OnHold || status === ProjectStatus.Cancelled) {
    return 'danger';
  }
  if (status === ProjectStatus.Completed || status === ProjectStatus.Closed) {
    return 'healthy';
  }
  if (timelinePct === null) {
    return completionPct >= 50 ? 'healthy' : 'warning';
  }
  const lag = timelinePct - completionPct;
  if (lag > 15) {
    return 'danger';
  }
  if (lag > 5) {
    return 'warning';
  }
  return 'healthy';
}

export function computeBudgetConsumedPercent(
  budgetAmount: number,
  actualAmount: number,
  fallbackCompletion: number,
): number {
  if (budgetAmount > 0) {
    return Math.min(100, Math.max(0, (actualAmount / budgetAmount) * 100));
  }
  return Math.min(100, Math.max(0, fallbackCompletion));
}

export function resolveProjectListError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('projectManagement.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('projectManagement.errorNetwork');
    }
  }
  return i18n.translate('projectManagement.errorGeneric');
}

export function resolveProjectFormError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('projectForm.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('projectForm.errorNetwork');
    }
  }
  return i18n.translate('projectForm.errorGeneric');
}

export function resolveProjectWorkspaceError(err: unknown, i18n: I18nService): string {
  return resolveApiError(err, i18n, {
    forbiddenKey: 'projectWorkspace.errorForbidden',
    fallbackKey: 'projectWorkspace.errorGeneric',
  });
}

export function resolveMyTasksError(err: unknown, i18n: I18nService): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 404) {
      return i18n.translate('myTasks.errorNotFound');
    }
    if (err.status === 0) {
      return i18n.translate('myTasks.errorNetwork');
    }
  }
  return resolveApiError(err, i18n, {
    forbiddenKey: 'myTasks.errorForbidden',
    fallbackKey: 'myTasks.errorGeneric',
  });
}

export function resolveMyTimesheetError(err: unknown, i18n: I18nService): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return i18n.translate('myTimesheet.errorNetwork');
    }
  }
  return resolveApiError(err, i18n, {
    forbiddenKey: 'myTimesheet.errorForbidden',
    fallbackKey: 'myTimesheet.errorGeneric',
  });
}

export function projectWorkItemTypeLabel(type: ProjectWorkItemTypeValue, i18n: I18nService): string {
  switch (type) {
    case ProjectWorkItemType.Phase:
      return i18n.translate('projectWorkspace.workItemTypePhase');
    case ProjectWorkItemType.Deliverable:
      return i18n.translate('projectWorkspace.workItemTypeDeliverable');
    case ProjectWorkItemType.Package:
      return i18n.translate('projectWorkspace.workItemTypePackage');
    case ProjectWorkItemType.TaskGroup:
      return i18n.translate('projectWorkspace.workItemTypeTaskGroup');
    case ProjectWorkItemType.MilestoneContainer:
      return i18n.translate('projectWorkspace.workItemTypeMilestoneContainer');
    case ProjectWorkItemType.Sprint:
      return i18n.translate('projectWorkspace.workItemTypeSprint');
    case ProjectWorkItemType.Epic:
      return i18n.translate('projectWorkspace.workItemTypeEpic');
    case ProjectWorkItemType.UserStory:
      return i18n.translate('projectWorkspace.workItemTypeUserStory');
    case ProjectWorkItemType.BacklogItem:
      return i18n.translate('projectWorkspace.workItemTypeBacklogItem');
    default:
      return '—';
  }
}

export function projectTaskStatusLabel(status: ProjectTaskStatusValue, i18n: I18nService): string {
  switch (status) {
    case ProjectTaskStatus.NotStarted:
      return i18n.translate('projectWorkspace.taskStatusNotStarted');
    case ProjectTaskStatus.InProgress:
      return i18n.translate('projectWorkspace.taskStatusInProgress');
    case ProjectTaskStatus.Completed:
      return i18n.translate('projectWorkspace.taskStatusCompleted');
    case ProjectTaskStatus.OnHold:
      return i18n.translate('projectWorkspace.taskStatusOnHold');
    case ProjectTaskStatus.Cancelled:
      return i18n.translate('projectWorkspace.taskStatusCancelled');
    default:
      return '—';
  }
}

export function projectTaskPriorityLabel(priority: ProjectTaskPriorityValue, i18n: I18nService): string {
  switch (priority) {
    case ProjectTaskPriority.Low:
      return i18n.translate('projectWorkspace.priorityLow');
    case ProjectTaskPriority.Medium:
      return i18n.translate('projectWorkspace.priorityMedium');
    case ProjectTaskPriority.High:
      return i18n.translate('projectWorkspace.priorityHigh');
    case ProjectTaskPriority.Critical:
      return i18n.translate('projectWorkspace.priorityCritical');
    default:
      return '—';
  }
}

export function projectMilestoneTypeLabel(type: ProjectMilestoneTypeValue, i18n: I18nService): string {
  switch (type) {
    case ProjectMilestoneType.BillingTrigger:
      return i18n.translate('projectWorkspace.milestoneTypeBillingTrigger');
    case ProjectMilestoneType.Approval:
      return i18n.translate('projectWorkspace.milestoneTypeApproval');
    case ProjectMilestoneType.Completion:
      return i18n.translate('projectWorkspace.milestoneTypeCompletion');
    default:
      return '—';
  }
}

export function projectTimesheetApprovalStatusLabel(
  status: ProjectTimesheetApprovalStatusValue,
  i18n: I18nService,
): string {
  switch (status) {
    case ProjectTimesheetApprovalStatus.Draft:
      return i18n.translate('projectWorkspace.timesheetStatusDraft');
    case ProjectTimesheetApprovalStatus.PendingApproval:
      return i18n.translate('projectWorkspace.timesheetStatusPendingApproval');
    case ProjectTimesheetApprovalStatus.Approved:
      return i18n.translate('projectWorkspace.timesheetStatusApproved');
    case ProjectTimesheetApprovalStatus.Rejected:
      return i18n.translate('projectWorkspace.timesheetStatusRejected');
    default:
      return '—';
  }
}

export function projectSubcontractStatusLabel(status: ProjectSubcontractStatusValue, i18n: I18nService): string {
  switch (status) {
    case ProjectSubcontractStatus.Draft:
      return i18n.translate('projectWorkspace.subcontractStatusDraft');
    case ProjectSubcontractStatus.Active:
      return i18n.translate('projectWorkspace.subcontractStatusActive');
    case ProjectSubcontractStatus.Completed:
      return i18n.translate('projectWorkspace.subcontractStatusCompleted');
    case ProjectSubcontractStatus.Closed:
      return i18n.translate('projectWorkspace.subcontractStatusClosed');
    case ProjectSubcontractStatus.Cancelled:
      return i18n.translate('projectWorkspace.subcontractStatusCancelled');
    default:
      return '—';
  }
}

export function projectChangeRequestStatusLabel(
  status: ProjectChangeRequestStatusValue,
  i18n: I18nService,
): string {
  switch (status) {
    case ProjectChangeRequestStatus.Draft:
      return i18n.translate('projectWorkspace.changeRequestStatusDraft');
    case ProjectChangeRequestStatus.PendingApproval:
      return i18n.translate('projectWorkspace.changeRequestStatusPendingApproval');
    case ProjectChangeRequestStatus.Approved:
      return i18n.translate('projectWorkspace.changeRequestStatusApproved');
    case ProjectChangeRequestStatus.Rejected:
      return i18n.translate('projectWorkspace.changeRequestStatusRejected');
    case ProjectChangeRequestStatus.Cancelled:
      return i18n.translate('projectWorkspace.changeRequestStatusCancelled');
    default:
      return '—';
  }
}

export function projectDocumentWorkflowStatusLabel(
  status: ProjectDocumentWorkflowStatusValue,
  i18n: I18nService,
): string {
  switch (status) {
    case ProjectDocumentWorkflowStatus.Draft:
      return i18n.translate('projectWorkspace.docWorkflowStatusDraft');
    case ProjectDocumentWorkflowStatus.PendingApproval:
      return i18n.translate('projectWorkspace.docWorkflowStatusPendingApproval');
    case ProjectDocumentWorkflowStatus.Approved:
      return i18n.translate('projectWorkspace.docWorkflowStatusApproved');
    case ProjectDocumentWorkflowStatus.Posted:
      return i18n.translate('projectWorkspace.docWorkflowStatusPosted');
    case ProjectDocumentWorkflowStatus.Cancelled:
      return i18n.translate('projectWorkspace.docWorkflowStatusCancelled');
    case ProjectDocumentWorkflowStatus.Closed:
      return i18n.translate('projectWorkspace.docWorkflowStatusClosed');
    case ProjectDocumentWorkflowStatus.UnderDelivery:
      return i18n.translate('projectWorkspace.docWorkflowStatusUnderDelivery');
    default:
      return '—';
  }
}

export function projectProgressClaimBillingMethodLabel(
  method: ProjectProgressClaimBillingMethodValue,
  i18n: I18nService,
): string {
  switch (method) {
    case ProjectProgressClaimBillingMethod.Milestone:
      return i18n.translate('projectWorkspace.claimBillingMilestone');
    case ProjectProgressClaimBillingMethod.Percentage:
      return i18n.translate('projectWorkspace.claimBillingPercentage');
    case ProjectProgressClaimBillingMethod.TimeAndMaterial:
      return i18n.translate('projectWorkspace.claimBillingTimeAndMaterial');
    case ProjectProgressClaimBillingMethod.FixedPrice:
      return i18n.translate('projectWorkspace.claimBillingFixedPrice');
    default:
      return '—';
  }
}

export function projectRiskProbabilityLabel(probability: ProjectRiskProbabilityValue, i18n: I18nService): string {
  switch (probability) {
    case ProjectRiskProbability.Low:
      return i18n.translate('projectWorkspace.riskProbabilityLow');
    case ProjectRiskProbability.Medium:
      return i18n.translate('projectWorkspace.riskProbabilityMedium');
    case ProjectRiskProbability.High:
      return i18n.translate('projectWorkspace.riskProbabilityHigh');
    case ProjectRiskProbability.VeryHigh:
      return i18n.translate('projectWorkspace.riskProbabilityVeryHigh');
    default:
      return '—';
  }
}

export function projectRiskImpactLabel(impact: ProjectRiskImpactValue, i18n: I18nService): string {
  switch (impact) {
    case ProjectRiskImpact.Low:
      return i18n.translate('projectWorkspace.riskImpactLow');
    case ProjectRiskImpact.Medium:
      return i18n.translate('projectWorkspace.riskImpactMedium');
    case ProjectRiskImpact.High:
      return i18n.translate('projectWorkspace.riskImpactHigh');
    case ProjectRiskImpact.Critical:
      return i18n.translate('projectWorkspace.riskImpactCritical');
    default:
      return '—';
  }
}

export function projectRiskStatusLabel(status: ProjectRiskStatusValue, i18n: I18nService): string {
  switch (status) {
    case ProjectRiskStatus.Open:
      return i18n.translate('projectWorkspace.riskStatusOpen');
    case ProjectRiskStatus.Mitigated:
      return i18n.translate('projectWorkspace.riskStatusMitigated');
    case ProjectRiskStatus.Closed:
      return i18n.translate('projectWorkspace.riskStatusClosed');
    default:
      return '—';
  }
}

export function projectDocumentStatusLabel(status: ProjectDocumentStatusValue, i18n: I18nService): string {
  switch (status) {
    case ProjectDocumentStatus.Draft:
      return i18n.translate('projectWorkspace.documentStatusDraft');
    case ProjectDocumentStatus.Active:
      return i18n.translate('projectWorkspace.documentStatusActive');
    case ProjectDocumentStatus.Completed:
      return i18n.translate('projectWorkspace.documentStatusCompleted');
    case ProjectDocumentStatus.Closed:
      return i18n.translate('projectWorkspace.documentStatusClosed');
    default:
      return '—';
  }
}

export function projectResourceTypeLabel(type: ProjectResourceTypeValue, i18n: I18nService): string {
  switch (type) {
    case ProjectResourceType.Employee:
      return i18n.translate('projectWorkspace.resourceTypeEmployee');
    case ProjectResourceType.Equipment:
      return i18n.translate('projectWorkspace.resourceTypeEquipment');
    case ProjectResourceType.Vehicle:
      return i18n.translate('projectWorkspace.resourceTypeVehicle');
    case ProjectResourceType.Machine:
      return i18n.translate('projectWorkspace.resourceTypeMachine');
    default:
      return '—';
  }
}

export function formatProjectDate(value: string | null | undefined, lang: LocaleId): string {
  if (!value) {
    return '—';
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) {
    return value;
  }
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}
