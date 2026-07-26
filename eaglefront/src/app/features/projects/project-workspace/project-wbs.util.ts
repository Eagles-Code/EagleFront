import type {
  ProjectMilestoneListItemDto,
  ProjectTaskDependencyListItemDto,
  ProjectTaskListItemDto,
  ProjectWorkItemTreeNodeDto,
} from '../../../core/models/project.model';
import {
  ProjectTaskDependencyType,
  ProjectTaskPriority,
  ProjectTaskStatus,
  ProjectWorkItemType,
} from '../../../core/models/project.model';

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

export type WbsDisplayRowKind = 'phase' | 'task';

export type WbsDisplayStatus = 'completed' | 'inProgress' | 'scheduled' | 'delayed' | 'phase';

export interface WbsDisplayRow {
  id: string;
  code: string;
  name: string;
  kind: WbsDisplayRowKind;
  status: WbsDisplayStatus;
  progress: number;
  start: string | null;
  end: string | null;
  depth: number;
  workItemPublicId: string | null;
  taskPublicId: string | null;
  expandable: boolean;
  expanded: boolean;
  isCritical: boolean;
}

export interface WbsTimelineWeek {
  label: string;
  startMs: number;
  endMs: number;
}

export interface WbsTimelineRange {
  startMs: number;
  endMs: number;
  weeks: WbsTimelineWeek[];
  todayLeftPct: number | null;
}

export interface BuildWbsDisplayRowsOptions {
  collapsedPhaseIds?: Set<string>;
  criticalTaskIds?: Set<string>;
  nameForWorkItem: (node: ProjectWorkItemTreeNodeDto) => string;
  nameForTask: (task: ProjectTaskListItemDto) => string;
}

export function isTaskDelayed(task: ProjectTaskListItemDto): boolean {
  if (task.status === ProjectTaskStatus.Completed || task.status === ProjectTaskStatus.Cancelled) {
    return false;
  }
  if (!task.finishDate) {
    return false;
  }
  const finish = Date.parse(task.finishDate.slice(0, 10));
  if (!Number.isFinite(finish)) {
    return false;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return finish < today.getTime();
}

export function taskDisplayStatus(task: ProjectTaskListItemDto): WbsDisplayStatus {
  if (isTaskDelayed(task)) {
    return 'delayed';
  }
  switch (task.status) {
    case ProjectTaskStatus.Completed:
      return 'completed';
    case ProjectTaskStatus.InProgress:
      return 'inProgress';
    default:
      return 'scheduled';
  }
}

export function computeCriticalTaskIds(
  tasks: ProjectTaskListItemDto[],
  dependencies: ProjectTaskDependencyListItemDto[],
): Set<string> {
  const critical = new Set<string>();
  for (const task of tasks) {
    if (task.priority === ProjectTaskPriority.Critical || isTaskDelayed(task)) {
      critical.add(task.publicId);
    }
  }

  const edges = new Map<string, string[]>();
  for (const dep of dependencies) {
    const list = edges.get(dep.predecessorTaskPublicId) ?? [];
    list.push(dep.successorTaskPublicId);
    edges.set(dep.predecessorTaskPublicId, list);
    const reverse = edges.get(dep.successorTaskPublicId) ?? [];
    reverse.push(dep.predecessorTaskPublicId);
    edges.set(dep.successorTaskPublicId, reverse);
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const id of [...critical]) {
      for (const neighbor of edges.get(id) ?? []) {
        if (!critical.has(neighbor)) {
          critical.add(neighbor);
          changed = true;
        }
      }
    }
  }

  return critical;
}

function collectSubtreeTasks(
  node: ProjectWorkItemTreeNodeDto,
  tasks: ProjectTaskListItemDto[],
): ProjectTaskListItemDto[] {
  const ids = collectSubtreeIds(node);
  return tasks.filter((t) => ids.has(t.workItemPublicId));
}

function phaseDateRange(
  node: ProjectWorkItemTreeNodeDto,
  tasks: ProjectTaskListItemDto[],
): { start: string | null; end: string | null } {
  const related = collectSubtreeTasks(node, tasks).filter((t) => t.startDate && t.finishDate);
  if (related.length === 0) {
    return { start: null, end: null };
  }
  const starts = related.map((t) => t.startDate!.slice(0, 10)).sort();
  const ends = related.map((t) => t.finishDate!.slice(0, 10)).sort();
  return { start: starts[0] ?? null, end: ends.at(-1) ?? null };
}

export function buildWbsDisplayRows(
  tree: ProjectWorkItemTreeNodeDto[],
  tasks: ProjectTaskListItemDto[],
  options: BuildWbsDisplayRowsOptions,
): WbsDisplayRow[] {
  const collapsed = options.collapsedPhaseIds ?? new Set<string>();
  const critical = options.criticalTaskIds ?? new Set<string>();
  const rows: WbsDisplayRow[] = [];

  tree.forEach((root, rootIndex) => {
    const phaseCode = `${rootIndex + 1}.0`;
    const expanded = !collapsed.has(root.publicId);
    const subtreeTasks = collectSubtreeTasks(root, tasks);
    const range = phaseDateRange(root, tasks);

    rows.push({
      id: root.publicId,
      code: phaseCode,
      name: options.nameForWorkItem(root),
      kind: 'phase',
      status: 'phase',
      progress: computeNodeProgress(root, tasks),
      start: range.start,
      end: range.end,
      depth: 0,
      workItemPublicId: root.publicId,
      taskPublicId: null,
      expandable: subtreeTasks.length > 0 || (root.children?.length ?? 0) > 0,
      expanded,
      isCritical: false,
    });

    if (!expanded) {
      return;
    }

    subtreeTasks.forEach((task, taskIndex) => {
      rows.push({
        id: task.publicId,
        code: `${rootIndex + 1}.${taskIndex + 1}`,
        name: options.nameForTask(task),
        kind: 'task',
        status: taskDisplayStatus(task),
        progress: task.completionPercentage,
        start: task.startDate?.slice(0, 10) ?? null,
        end: task.finishDate?.slice(0, 10) ?? null,
        depth: 1,
        workItemPublicId: task.workItemPublicId,
        taskPublicId: task.publicId,
        expandable: false,
        expanded: true,
        isCritical: critical.has(task.publicId),
      });
    });
  });

  return rows;
}

export function filterWbsDisplayRows(rows: WbsDisplayRow[], query: string): WbsDisplayRow[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return rows;
  }

  const visiblePhaseCodes = new Set<string>();
  for (const row of rows) {
    const matches = row.code.includes(q) || row.name.toLowerCase().includes(q);
    if (!matches) {
      continue;
    }
    if (row.kind === 'phase') {
      visiblePhaseCodes.add(row.code);
    } else {
      visiblePhaseCodes.add(`${row.code.split('.')[0]}.0`);
    }
  }

  if (visiblePhaseCodes.size === 0) {
    return [];
  }

  const out: WbsDisplayRow[] = [];
  for (const row of rows) {
    if (row.kind === 'phase') {
      if (visiblePhaseCodes.has(row.code)) {
        out.push({ ...row, expanded: true });
      }
      continue;
    }
    const phaseCode = `${row.code.split('.')[0]}.0`;
    if (!visiblePhaseCodes.has(phaseCode)) {
      continue;
    }
    const phaseMatches = rows.some(
      (r) => r.kind === 'phase' && r.code === phaseCode && (r.code.includes(q) || r.name.toLowerCase().includes(q)),
    );
    if (phaseMatches || row.code.includes(q) || row.name.toLowerCase().includes(q)) {
      out.push(row);
    }
  }

  return out;
}

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function computeTimelineRange(
  rows: WbsDisplayRow[],
  locale: string,
  zoomPct = 100,
): WbsTimelineRange {
  const dated = rows.filter((r) => r.start && r.end);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let startMs = today.getTime() - 7 * 24 * 60 * 60 * 1000;
  let endMs = today.getTime() + 28 * 24 * 60 * 60 * 1000;

  if (dated.length > 0) {
    const starts = dated.map((r) => Date.parse(r.start!)).filter(Number.isFinite);
    const ends = dated.map((r) => Date.parse(r.end!)).filter(Number.isFinite);
    startMs = Math.min(...starts, startMs);
    endMs = Math.max(...ends, endMs);
  }

  const pad = 3 * 24 * 60 * 60 * 1000;
  startMs = startOfWeek(new Date(startMs - pad)).getTime();
  endMs = startOfWeek(new Date(endMs + pad)).getTime() + 6 * 24 * 60 * 60 * 1000;

  const scale = zoomPct / 100;
  const totalMs = (endMs - startMs) / scale;
  endMs = startMs + totalMs;

  const weeks: WbsTimelineWeek[] = [];
  let cursor = startMs;
  while (cursor <= endMs) {
    const weekStart = new Date(cursor);
    const weekEnd = new Date(cursor + 6 * 24 * 60 * 60 * 1000);
    weekEnd.setHours(23, 59, 59, 999);
    weeks.push({
      label: weekStart.toLocaleDateString(locale, { day: 'numeric', month: 'short' }),
      startMs: cursor,
      endMs: weekEnd.getTime(),
    });
    cursor += 7 * 24 * 60 * 60 * 1000;
  }

  const todayLeftPct =
    today.getTime() >= startMs && today.getTime() <= endMs
      ? ((today.getTime() - startMs) / (endMs - startMs)) * 100
      : null;

  return { startMs, endMs, weeks, todayLeftPct };
}

export function ganttBarMetrics(
  row: WbsDisplayRow,
  range: WbsTimelineRange,
): { leftPct: number; widthPct: number } | null {
  if (!row.start || !row.end) {
    return null;
  }
  const start = Date.parse(row.start);
  const end = Date.parse(row.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return null;
  }
  const total = range.endMs - range.startMs;
  if (total <= 0) {
    return null;
  }
  const leftPct = ((Math.max(start, range.startMs) - range.startMs) / total) * 100;
  const widthPct = ((Math.min(end, range.endMs) - Math.max(start, range.startMs)) / total) * 100;
  return { leftPct: Math.max(0, leftPct), widthPct: Math.max(0.5, widthPct) };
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
