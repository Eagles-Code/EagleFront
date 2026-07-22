import { DecimalPipe, NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import Gantt from 'frappe-gantt';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../../core/auth/auth.service';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';
import type {
  ProjectTaskDependencyListItemDto,
  ProjectTaskListItemDto,
  ProjectWorkItemTreeNodeDto,
  ProjectWorkItemTypeValue,
} from '../../../../../core/models/project.model';
import { ProjectWorkItemType } from '../../../../../core/models/project.model';
import { ProjectTaskDependenciesService } from '../../../../../core/projects/project-task-dependencies.service';
import { ProjectTasksService } from '../../../../../core/projects/project-tasks.service';
import { ProjectWorkItemsService } from '../../../../../core/projects/project-work-items.service';
import {
  PROJECT_WORK_ITEM_PERMISSIONS,
  authHasProjectPermission,
} from '../../../../../core/projects/project-permissions';
import {
  formatProjectDate,
  projectWorkItemTypeLabel,
  resolveProjectWorkspaceError,
} from '../../../project.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  buildWbsGanttTasks,
  collectWorkItemDescendantIds,
  computeNodeProgress,
  findActivePhase,
  flattenWorkItemPickerOptions,
  isActivePhaseNode,
  progressBarClass,
} from '../../project-wbs.util';
import { ProjectWorkspaceExportMenuComponent } from '../../project-workspace-export-menu/project-workspace-export-menu.component';

type WbsViewMode = 'tree' | 'gantt' | 'split';
type WbsModalMode = 'create' | 'edit';

@Component({
  selector: 'app-project-wbs-tab',
  imports: [TranslatePipe, FormsModule, DecimalPipe, NgTemplateOutlet, ProjectWorkspaceExportMenuComponent],
  templateUrl: './project-wbs-tab.component.html',
  styleUrl: './project-wbs-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectWbsTabComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProjectWorkItemsService);
  private readonly tasksApi = inject(ProjectTasksService);
  private readonly dependenciesApi = inject(ProjectTaskDependenciesService);

  private readonly ganttHost = viewChild<ElementRef<HTMLElement>>('ganttHost');
  private ganttInstance: Gantt | null = null;
  private ganttRenderScheduled = false;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly tree = signal<ProjectWorkItemTreeNodeDto[]>([]);
  protected readonly tasks = signal<ProjectTaskListItemDto[]>([]);
  protected readonly dependencies = signal<ProjectTaskDependencyListItemDto[]>([]);
  protected readonly lastUpdated = signal<string | null>(null);
  protected readonly showModal = signal(false);
  protected readonly modalMode = signal<WbsModalMode>('create');
  protected readonly editingWorkItemId = signal<string | null>(null);
  protected readonly viewMode = signal<WbsViewMode>('tree');

  protected formNameAr = '';
  protected formNameEn = '';
  protected formSortOrder = 0;
  protected formType: ProjectWorkItemTypeValue = ProjectWorkItemType.Phase;
  protected formParentWorkItemId: string | null = null;

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly projectPublicId = computed(() => workspaceProjectPublicId(this.route));
  protected readonly workItemTypes = [
    ProjectWorkItemType.Phase,
    ProjectWorkItemType.Deliverable,
    ProjectWorkItemType.Package,
    ProjectWorkItemType.TaskGroup,
  ];
  protected readonly activePhase = computed(() => findActivePhase(this.tree(), this.tasks()));
  protected readonly showTreePanel = computed(() => {
    const mode = this.viewMode();
    return mode === 'tree' || mode === 'split';
  });
  protected readonly showGanttPanel = computed(() => {
    const mode = this.viewMode();
    return mode === 'gantt' || mode === 'split';
  });
  protected readonly parentOptions = computed(() => {
    const exclude = this.modalMode() === 'edit' ? this.editingExcludeIds() : new Set<string>();
    return flattenWorkItemPickerOptions(this.tree(), (node) => this.nodeName(node), exclude);
  });
  protected readonly ganttHasTasks = computed(() =>
    buildWbsGanttTasks(this.tasks(), this.dependencies(), (task) => this.taskName(task)).length > 0,
  );

  private readonly editingExcludeIds = computed(() => {
    const editId = this.editingWorkItemId();
    if (!editId) {
      return new Set<string>();
    }
    const node = this.findNodeById(this.tree(), editId);
    return node ? collectWorkItemDescendantIds(node) : new Set([editId]);
  });

  constructor() {
    this.load();
    if (isPlatformBrowser(this.platformId)) {
      afterNextRender(() => this.scheduleGanttRender(), { injector: this.injector });
    }
    effect(() => {
      this.viewMode();
      this.tasks();
      this.dependencies();
      this.lang();
      if (isPlatformBrowser(this.platformId)) {
        this.scheduleGanttRender();
      }
    });
  }

  protected nodeName(node: ProjectWorkItemTreeNodeDto): string {
    return bilingualName(this.lang(), node.nameAr, node.nameEn);
  }

  protected taskName(task: ProjectTaskListItemDto): string {
    return bilingualName(this.lang(), task.nameAr, task.nameEn);
  }

  protected parentLabel(publicId: string): string {
    const node = this.findNodeById(this.tree(), publicId);
    return node ? this.nodeName(node) : publicId;
  }

  protected typeLabel(type: number): string {
    return projectWorkItemTypeLabel(type as never, this.i18n);
  }

  protected formatDate(value: string | null | undefined): string {
    return formatProjectDate(value, this.lang());
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_WORK_ITEM_PERMISSIONS.edit);
  }

  protected nodeProgress(node: ProjectWorkItemTreeNodeDto): number {
    return computeNodeProgress(node, this.tasks());
  }

  protected progressBarClass(pct: number): string {
    return progressBarClass(pct);
  }

  protected isActivePhase(node: ProjectWorkItemTreeNodeDto): boolean {
    return isActivePhaseNode(node, this.activePhase());
  }

  protected modalTitleKey(): string {
    return this.modalMode() === 'edit' ? 'projectWorkspace.actionEdit' : 'projectWorkspace.actionAdd';
  }

  protected openCreate(parentPublicId: string | null = null): void {
    this.modalMode.set('create');
    this.editingWorkItemId.set(null);
    this.formNameAr = '';
    this.formNameEn = '';
    this.formSortOrder = 0;
    this.formType = ProjectWorkItemType.Phase;
    this.formParentWorkItemId = parentPublicId;
    this.showModal.set(true);
  }

  protected openEdit(node: ProjectWorkItemTreeNodeDto): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.modalMode.set('edit');
    this.editingWorkItemId.set(node.publicId);
    this.api
      .getByPublicId(projectPublicId, node.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.formNameAr = detail.nameAr;
          this.formNameEn = detail.nameEn;
          this.formSortOrder = detail.sortOrder;
          this.formType = detail.workItemType;
          this.formParentWorkItemId = detail.parentWorkItemPublicId;
          this.showModal.set(true);
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected save(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId || !this.formNameAr.trim() || !this.formNameEn.trim()) {
      return;
    }
    if (this.modalMode() === 'create') {
      this.saveCreate(projectPublicId);
      return;
    }
    this.saveEdit(projectPublicId);
  }

  protected remove(publicId: string): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId || !globalThis.confirm?.(this.i18n.translate('projectWorkspace.confirmDelete'))) {
      return;
    }
    this.api
      .delete(projectPublicId, publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)) });
  }

  protected load(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.loading.set(true);
    forkJoin({
      workItems: this.api.listTree(projectPublicId),
      tasks: this.tasksApi.list(projectPublicId),
      dependencies: this.dependenciesApi.list(projectPublicId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ workItems, tasks, dependencies }) => {
          this.tree.set(workItems);
          this.tasks.set(tasks);
          this.dependencies.set(dependencies);
          this.lastUpdated.set(new Date().toISOString());
          this.loading.set(false);
          this.scheduleGanttRender();
        },
        error: (err) => {
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private saveCreate(projectPublicId: string): void {
    this.saving.set(true);
    this.api
      .create(projectPublicId, {
        parentWorkItemPublicId: this.formParentWorkItemId?.trim() || null,
        workItemType: this.formType as never,
        nameAr: this.formNameAr,
        nameEn: this.formNameEn,
        sortOrder: this.formSortOrder,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.showModal.set(false);
          this.load();
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private saveEdit(projectPublicId: string): void {
    const publicId = this.editingWorkItemId();
    if (!publicId) {
      return;
    }
    this.saving.set(true);
    this.api
      .getByPublicId(projectPublicId, publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.api
            .update(projectPublicId, publicId, {
              workItemType: this.formType as never,
              nameAr: this.formNameAr,
              nameEn: this.formNameEn,
              description: detail.description,
              sortOrder: this.formSortOrder,
            })
            .pipe(
              finalize(() => this.saving.set(false)),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: () => {
                this.showModal.set(false);
                this.load();
              },
              error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
            });
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
        },
      });
  }

  private scheduleGanttRender(): void {
    if (!isPlatformBrowser(this.platformId) || !this.showGanttPanel()) {
      return;
    }
    if (this.ganttRenderScheduled) {
      return;
    }
    this.ganttRenderScheduled = true;
    queueMicrotask(() => {
      this.ganttRenderScheduled = false;
      this.renderGantt();
    });
  }

  private renderGantt(): void {
    const host = this.ganttHost()?.nativeElement;
    if (!host || !this.showGanttPanel()) {
      return;
    }

    host.innerHTML = '';
    this.ganttInstance = null;

    const rows = buildWbsGanttTasks(this.tasks(), this.dependencies(), (task) => this.taskName(task));
    if (rows.length === 0) {
      return;
    }

    const readonlyDates = !this.canEdit() || this.saving();
    this.ganttInstance = new Gantt(host, rows, {
      view_mode: 'Day',
      bar_height: 28,
      padding: 16,
      language: this.lang() === 'ar' ? 'ar' : 'en',
      readonly_dates: readonlyDates,
      readonly_progress: true,
      on_date_change: (task, start, end) => {
        this.updateTaskSchedule(task.id, start, end);
      },
    });

    if (this.lang() === 'ar') {
      const container = host.querySelector('.gantt-container') as HTMLElement | null;
      if (container) {
        container.classList.add('pws-gantt-container--rtl');
        container.scrollLeft = container.scrollWidth;
      }
    }
  }

  private updateTaskSchedule(taskPublicId: string, start: Date, end: Date): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId || !this.canEdit()) {
      this.scheduleGanttRender();
      return;
    }

    const startIso = this.toIsoDate(start);
    const finishIso = this.toIsoDate(end);
    if (!startIso || !finishIso) {
      return;
    }

    this.saving.set(true);
    this.tasksApi
      .getByPublicId(projectPublicId, taskPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.tasksApi
            .update(projectPublicId, taskPublicId, {
              nameAr: detail.nameAr,
              nameEn: detail.nameEn,
              description: detail.description,
              estimatedHours: detail.estimatedHours,
              actualHours: detail.actualHours,
              estimatedCost: detail.estimatedCost,
              actualCost: detail.actualCost,
              assignedEmployeePublicId: detail.assignedEmployeePublicId,
              priority: detail.priority,
              status: detail.status,
              completionPercentage: detail.completionPercentage,
              startDate: startIso,
              finishDate: finishIso,
            })
            .pipe(
              finalize(() => this.saving.set(false)),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: () => this.load(),
              error: (err) => {
                this.error.set(resolveProjectWorkspaceError(err, this.i18n));
                this.scheduleGanttRender();
              },
            });
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.scheduleGanttRender();
        },
      });
  }

  private toIsoDate(value: Date): string | null {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
      return null;
    }
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private findNodeById(
    nodes: ProjectWorkItemTreeNodeDto[],
    publicId: string,
  ): ProjectWorkItemTreeNodeDto | null {
    for (const node of nodes) {
      if (node.publicId === publicId) {
        return node;
      }
      const child = this.findNodeById(node.children ?? [], publicId);
      if (child) {
        return child;
      }
    }
    return null;
  }
}
