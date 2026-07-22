import type {
  ProjectMilestoneListItemDto,
  ProjectTaskDependencyListItemDto,
  ProjectTaskListItemDto,
  ProjectWorkItemTreeNodeDto,
} from '../../../core/models/project.model';
import { ProjectTaskDependencyType, ProjectTaskStatus, ProjectWorkItemType } from '../../../core/models/project.model';

export interface WbsActivePhaseSummary {
  node: ProjectWorkItemTreeNodeDto;
  progress: number;
  remainingTasks: number;
}

export type OverviewPhaseStatus = 'completed' | 'active' | 'scheduled';

export interface OverviewPhaseItem {
  id: string;
  nameAr: string;
  nameEn: string;
  progress: number;
  status: OverviewPhaseStatus;
  dueDate: string | null;
  source: 'wbs' | 'milestone';
}

export function collectSubtreeIds(node: ProjectWorkItemTreeNodeDto): Set<string> {
  const ids = new Set<string>([node.publicId]);
  for (const child of node.children ?? []) {
    for (const id of collectSubtreeIds(child)) {
      ids.add(id);
    }
  }
  return ids;
}

export function directWorkItemProgress(
  tasks: ProjectTaskListItemDto[],
  workItemPublicId: string,
): number | null {
  const related = tasks.filter((t) => t.workItemPublicId === workItemPublicId);
  if (related.length === 0) {
    return null;
  }
  return Math.round(
    related.reduce((sum, task) => sum + task.completionPercentage, 0) / related.length,
  );
}

export function computeNodeProgress(
  node: ProjectWorkItemTreeNodeDto,
  tasks: ProjectTaskListItemDto[],
): number {
  const direct = directWorkItemProgress(tasks, node.publicId);
  const childValues =
    node.children?.map((child) => computeNodeProgress(child, tasks)).filter((v) => v >= 0) ?? [];
  if (direct !== null) {
    if (childValues.length === 0) {
      return direct;
    }
    return Math.round((direct + childValues.reduce((sum, v) => sum + v, 0)) / (1 + childValues.length));
  }
  if (childValues.length === 0) {
    return 0;
  }
  return Math.round(childValues.reduce((sum, v) => sum + v, 0) / childValues.length);
}

export function collectPhases(nodes: ProjectWorkItemTreeNodeDto[]): ProjectWorkItemTreeNodeDto[] {
  const out: ProjectWorkItemTreeNodeDto[] = [];
  const walk = (list: ProjectWorkItemTreeNodeDto[]): void => {
    for (const node of list) {
      if (node.workItemType === ProjectWorkItemType.Phase) {
        out.push(node);
      }
      if (node.children?.length) {
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return out;
}

export function findActivePhase(
  nodes: ProjectWorkItemTreeNodeDto[],
  tasks: ProjectTaskListItemDto[],
): WbsActivePhaseSummary | null {
  const phases = collectPhases(nodes);
  for (const phase of phases) {
    const progress = computeNodeProgress(phase, tasks);
    const ids = collectSubtreeIds(phase);
    const related = tasks.filter((t) => ids.has(t.workItemPublicId));
    const remaining = related.filter((t) => t.status !== ProjectTaskStatus.Completed).length;
    const inProgress = related.some((t) => t.status === ProjectTaskStatus.InProgress);
    if ((progress > 0 && progress < 100) || inProgress) {
      return { node: phase, progress, remainingTasks: remaining };
    }
  }
  return phases[0]
    ? {
        node: phases[0],
        progress: computeNodeProgress(phases[0], tasks),
        remainingTasks: tasks.filter(
          (t) =>
            collectSubtreeIds(phases[0]).has(t.workItemPublicId) &&
            t.status !== ProjectTaskStatus.Completed,
        ).length,
      }
    : null;
}

export function progressBarClass(pct: number): string {
  if (pct >= 100) {
    return 'pws-progress__bar--done';
  }
  if (pct < 35) {
    return 'pws-progress__bar--danger';
  }
  if (pct < 70) {
    return 'pws-progress__bar--warning';
  }
  return '';
}

export function isActivePhaseNode(
  node: ProjectWorkItemTreeNodeDto,
  active: WbsActivePhaseSummary | null,
): boolean {
  return active?.node.publicId === node.publicId;
}

export function buildOverviewPhases(
  tree: ProjectWorkItemTreeNodeDto[],
  tasks: ProjectTaskListItemDto[],
  milestones: ProjectMilestoneListItemDto[],
): OverviewPhaseItem[] {
  const phases = collectPhases(tree);
  const active = findActivePhase(tree, tasks);

  if (phases.length > 0) {
    return phases.map((phase) => {
      const progress = computeNodeProgress(phase, tasks);
      const ids = collectSubtreeIds(phase);
      const related = tasks.filter((t) => ids.has(t.workItemPublicId));
      const maxFinish = related
        .map((t) => t.finishDate)
        .filter(Boolean)
        .sort()
        .at(-1) ?? null;

      let status: OverviewPhaseStatus = 'scheduled';
      if (progress >= 100) {
        status = 'completed';
      } else if (isActivePhaseNode(phase, active)) {
        status = 'active';
      }

      return {
        id: phase.publicId,
        nameAr: phase.nameAr,
        nameEn: phase.nameEn,
        progress,
        status,
        dueDate: maxFinish,
        source: 'wbs' as const,
      };
    });
  }

  return milestones.map((m) => ({
    id: m.publicId,
    nameAr: m.nameAr,
    nameEn: m.nameEn,
    progress: m.isCompleted ? 100 : 0,
    status: m.isCompleted ? 'completed' : 'scheduled',
    dueDate: m.dueDate,
    source: 'milestone' as const,
  }));
}

export interface WeeklyTaskBucket {
  label: string;
  completed: number;
  inProgress: number;
  planned: number;
}

export function buildWeeklyTaskBuckets(
  tasks: ProjectTaskListItemDto[],
  weekCount = 4,
  locale = 'ar',
): WeeklyTaskBucket[] {
  const buckets: WeeklyTaskBucket[] = [];
  const now = new Date();
  const startOfWeek = (date: Date): Date => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
  };

  for (let i = weekCount - 1; i >= 0; i--) {
    const weekStart = new Date(startOfWeek(now));
    weekStart.setDate(weekStart.getDate() - i * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    const label = `${weekStart.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}`;

    let completed = 0;
    let inProgress = 0;
    let planned = 0;

    for (const task of tasks) {
      const dateStr = task.finishDate ?? task.startDate;
      if (!dateStr) {
        continue;
      }
      const taskDate = new Date(dateStr);
      if (taskDate < weekStart || taskDate > weekEnd) {
        continue;
      }
      if (task.status === ProjectTaskStatus.Completed) {
        completed++;
      } else if (task.status === ProjectTaskStatus.InProgress) {
        inProgress++;
      } else {
        planned++;
      }
    }

    buckets.push({ label, completed, inProgress, planned });
  }

  if (buckets.every((b) => b.completed + b.inProgress + b.planned === 0) && tasks.length > 0) {
    const completed = tasks.filter((t) => t.status === ProjectTaskStatus.Completed).length;
    const inProgress = tasks.filter((t) => t.status === ProjectTaskStatus.InProgress).length;
    const planned = tasks.length - completed - inProgress;
    return [
      {
        label: buckets[buckets.length - 1]?.label ?? '',
        completed,
        inProgress,
        planned,
      },
    ];
  }

  return buckets;
}

export interface WbsGanttTaskRow {
  id: string;
  name: string;
  start: string;
  end: string;
  progress: number;
  dependencies?: string;
}

export function buildWbsGanttTasks(
  tasks: ProjectTaskListItemDto[],
  dependencies: ProjectTaskDependencyListItemDto[],
  taskName: (task: ProjectTaskListItemDto) => string,
): WbsGanttTaskRow[] {
  const scheduled = tasks.filter((t) => t.startDate && t.finishDate);
  if (scheduled.length === 0) {
    return [];
  }

  const predecessorMap = new Map<string, string[]>();
  for (const dep of dependencies) {
    if (dep.dependencyType !== ProjectTaskDependencyType.FinishToStart) {
      continue;
    }
    const list = predecessorMap.get(dep.successorTaskPublicId) ?? [];
    list.push(dep.predecessorTaskPublicId);
    predecessorMap.set(dep.successorTaskPublicId, list);
  }

  return scheduled.map((task) => {
    const preds = predecessorMap.get(task.publicId);
    return {
      id: task.publicId,
      name: taskName(task),
      start: toGanttDate(task.startDate!),
      end: toGanttDate(task.finishDate!),
      progress: task.completionPercentage,
      dependencies: preds?.length ? preds.join(',') : undefined,
    };
  });
}

function toGanttDate(value: string): string {
  const d = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : value;
}

export function collectWorkItemDescendantIds(node: ProjectWorkItemTreeNodeDto): Set<string> {
  return collectSubtreeIds(node);
}

export function flattenWorkItemPickerOptions(
  nodes: ProjectWorkItemTreeNodeDto[],
  labelFor: (node: ProjectWorkItemTreeNodeDto) => string,
  excludeIds: Set<string> = new Set(),
  depth = 0,
): { publicId: string; label: string }[] {
  const out: { publicId: string; label: string }[] = [];
  for (const node of nodes) {
    if (!excludeIds.has(node.publicId)) {
      const prefix = depth > 0 ? `${'—'.repeat(depth)} ` : '';
      out.push({ publicId: node.publicId, label: prefix + labelFor(node) });
    }
    if (node.children?.length) {
      out.push(...flattenWorkItemPickerOptions(node.children, labelFor, excludeIds, depth + 1));
    }
  }
  return out;
}

export function computeScheduleDays(
  plannedEndDate: string | null,
  plannedStartDate: string | null,
  completionPercentage: number,
): { days: number; early: boolean; onTime: boolean } | null {
  if (!plannedEndDate) {
    return null;
  }
  const end = Date.parse(plannedEndDate);
  if (!Number.isFinite(end)) {
    return null;
  }
  const today = Date.now();
  const daysToEnd = Math.ceil((end - today) / (1000 * 60 * 60 * 24));

  if (!plannedStartDate) {
    return { days: Math.abs(daysToEnd), early: daysToEnd > 0, onTime: daysToEnd >= 0 };
  }
  const start = Date.parse(plannedStartDate);
  if (!Number.isFinite(start) || end <= start) {
    return { days: Math.abs(daysToEnd), early: daysToEnd > 0, onTime: daysToEnd >= 0 };
  }

  const elapsed = Math.max(0, today - start);
  const total = end - start;
  const expectedProgress = Math.min(100, Math.round((elapsed / total) * 100));
  const ahead = completionPercentage - expectedProgress;

  if (ahead > 5) {
    const daysAhead = Math.round((ahead / 100) * (total / (1000 * 60 * 60 * 24)));
    return { days: Math.max(1, daysAhead), early: true, onTime: false };
  }
  if (daysToEnd < 0) {
    return { days: Math.abs(daysToEnd), early: false, onTime: false };
  }
  return { days: daysToEnd, early: false, onTime: true };
}
