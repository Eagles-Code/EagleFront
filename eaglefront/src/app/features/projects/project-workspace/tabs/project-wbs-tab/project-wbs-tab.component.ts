import { ToastService } from '../../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../../core/auth/auth.service';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';
import type {
  ProjectListItemDto,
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
import { ProjectsService } from '../../../../../core/projects/projects.service';
import {
  formatProjectDate,
  projectDisplayName,
  projectTaskStatusLabel,
  projectWorkItemTypeLabel,
  resolveProjectWorkspaceError,
} from '../../../project.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  buildWbsDisplayRows,
  collectWorkItemDescendantIds,
  computeCriticalTaskIds,
  computeTimelineRange,
  filterWbsDisplayRows,
  flattenWorkItemPickerOptions,
  ganttBarMetrics,
  type WbsDisplayRow,
  type WbsDisplayStatus,
  type WbsTimelineRange,
} from '../../project-wbs.util';
import { ProjectWorkspaceExportMenuComponent } from '../../project-workspace-export-menu/project-workspace-export-menu.component';

type WbsModalMode = 'create' | 'edit';

@Component({
  selector: 'app-project-wbs-tab',
  imports: [TranslatePipe, FormsModule, DecimalPipe, ProjectWorkspaceExportMenuComponent],
  templateUrl: './project-wbs-tab.component.html',
  styleUrl: './project-wbs-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectWbsTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProjectWorkItemsService);
  private readonly tasksApi = inject(ProjectTasksService);
  private readonly dependenciesApi = inject(ProjectTaskDependenciesService);
  private readonly projectsApi = inject(ProjectsService);

  protected readonly loading = signal(true);
  protected readonly projectsLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly tree = signal<ProjectWorkItemTreeNodeDto[]>([]);
  protected readonly tasks = signal<ProjectTaskListItemDto[]>([]);
  protected readonly dependencies = signal<ProjectTaskDependencyListItemDto[]>([]);
  protected readonly lastUpdated = signal<string | null>(null);
  protected readonly showModal = signal(false);
  protected readonly modalMode = signal<WbsModalMode>('create');
  protected readonly editingWorkItemId = signal<string | null>(null);
  protected readonly searchQuery = signal('');
  protected readonly zoomPct = signal(100);
  protected readonly showCriticalPath = signal(true);
  protected readonly collapsedPhaseIds = signal<Set<string>>(new Set());
  protected readonly projectOptions = signal<ProjectListItemDto[]>([]);
  protected readonly selectedProjectPickerId = signal('');
  protected readonly shareNotice = signal<string | null>(null);

  protected formNameAr = '';
  protected formNameEn = '';
  protected formSortOrder = 0;
  protected formType: ProjectWorkItemTypeValue = ProjectWorkItemType.Phase;
  protected formParentWorkItemId: string | null = null;

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly projectPublicId = computed(() => workspaceProjectPublicId(this.route));
  protected readonly needsProjectPicker = computed(() => !this.projectPublicId());
  protected readonly workItemTypes = [
    ProjectWorkItemType.Phase,
    ProjectWorkItemType.Deliverable,
    ProjectWorkItemType.Package,
    ProjectWorkItemType.TaskGroup,
  ];

  protected readonly criticalTaskIds = computed(() =>
    computeCriticalTaskIds(this.tasks(), this.dependencies()),
  );

  protected readonly allDisplayRows = computed(() =>
    buildWbsDisplayRows(this.tree(), this.tasks(), {
      collapsedPhaseIds: this.collapsedPhaseIds(),
      criticalTaskIds: this.criticalTaskIds(),
      nameForWorkItem: (node) => this.nodeName(node),
      nameForTask: (task) => this.taskName(task),
    }),
  );

  protected readonly displayRows = computed(() =>
    filterWbsDisplayRows(this.allDisplayRows(), this.searchQuery()),
  );

  protected readonly timeline = computed((): WbsTimelineRange =>
    computeTimelineRange(this.displayRows(), this.lang() === 'ar' ? 'ar-EG' : 'en-US', this.zoomPct()),
  );

  protected readonly parentOptions = computed(() => {
    const exclude = this.modalMode() === 'edit' ? this.editingExcludeIds() : new Set<string>();
    return flattenWorkItemPickerOptions(this.tree(), (node) => this.nodeName(node), exclude);
  });

  private readonly editingExcludeIds = computed(() => {
    const editId = this.editingWorkItemId();
    if (!editId) {
      return new Set<string>();
    }
    const node = this.findNodeById(this.tree(), editId);
    return node ? collectWorkItemDescendantIds(node) : new Set([editId]);
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.projectPublicId()) {
        this.load();
      } else {
        this.loading.set(false);
        this.loadProjectOptions();
      }
    });
  }

  protected nodeName(node: ProjectWorkItemTreeNodeDto): string {
    return bilingualName(this.lang(), node.nameAr, node.nameEn);
  }

  protected taskName(task: ProjectTaskListItemDto): string {
    return bilingualName(this.lang(), task.nameAr, task.nameEn);
  }

  protected projectOptionLabel(project: ProjectListItemDto): string {
    return projectDisplayName(project, this.lang());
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

  protected modalTitleKey(): string {
    return this.modalMode() === 'edit' ? 'projectWorkspace.actionEdit' : 'projectWorkspace.actionAdd';
  }

  protected statusLabel(row: WbsDisplayRow): string {
    if (row.kind === 'phase') {
      return '';
    }
    if (row.status === 'delayed') {
      return this.i18n.translate('wbsGantt.statusDelayed');
    }
    const task = this.tasks().find((t) => t.publicId === row.taskPublicId);
    if (!task) {
      return '—';
    }
    return projectTaskStatusLabel(task.status, this.i18n);
  }

  protected statusBadgeClass(status: WbsDisplayStatus): string {
    switch (status) {
      case 'completed':
        return 'pws-wbs-gantt__badge--done';
      case 'inProgress':
        return 'pws-wbs-gantt__badge--progress';
      case 'delayed':
        return 'pws-wbs-gantt__badge--delayed';
      case 'scheduled':
        return 'pws-wbs-gantt__badge--scheduled';
      default:
        return '';
    }
  }

  protected barClass(row: WbsDisplayRow): string {
    if (row.kind === 'phase') {
      return 'pws-wbs-gantt__bar--phase';
    }
    if (this.showCriticalPath() && row.isCritical) {
      return 'pws-wbs-gantt__bar--critical';
    }
    switch (row.status) {
      case 'completed':
        return 'pws-wbs-gantt__bar--done';
      case 'inProgress':
        return 'pws-wbs-gantt__bar--progress';
      case 'delayed':
        return 'pws-wbs-gantt__bar--delayed';
      default:
        return 'pws-wbs-gantt__bar--scheduled';
    }
  }

  protected barMetrics(row: WbsDisplayRow): { leftPct: number; widthPct: number } | null {
    return ganttBarMetrics(row, this.timeline());
  }

  protected onSearchInput(value: string): void {
    this.searchQuery.set(value);
  }

  protected zoomIn(): void {
    this.zoomPct.update((v) => Math.min(200, v + 25));
  }

  protected zoomOut(): void {
    this.zoomPct.update((v) => Math.max(50, v - 25));
  }

  protected toggleCriticalPath(): void {
    this.showCriticalPath.update((v) => !v);
  }

  protected togglePhase(publicId: string): void {
    this.collapsedPhaseIds.update((set) => {
      const next = new Set(set);
      if (next.has(publicId)) {
        next.delete(publicId);
      } else {
        next.add(publicId);
      }
      return next;
    });
  }

  protected isPhaseCollapsed(publicId: string): boolean {
    return this.collapsedPhaseIds().has(publicId);
  }

  protected shareLink(): void {
    const url = globalThis.location?.href;
    if (!url) {
      return;
    }
    globalThis.navigator?.clipboard?.writeText(url).then(
      () => {
        this.shareNotice.set(this.i18n.translate('wbsGantt.shareCopied'));
        setTimeout(() => this.shareNotice.set(null), 2500);
      },
      () => {
        this.shareNotice.set(this.i18n.translate('wbsGantt.shareFailed'));
      },
    );
  }

  protected onProjectPickerChange(publicId: string): void {
    this.selectedProjectPickerId.set(publicId);
    if (publicId) {
      void this.router.navigate(['/app/projects/wbs-gantt', publicId]);
    }
  }

  protected openCreate(): void {
    this.modalMode.set('create');
    this.editingWorkItemId.set(null);
    this.formNameAr = '';
    this.formNameEn = '';
    this.formSortOrder = 0;
    this.formType = ProjectWorkItemType.Phase;
    this.formParentWorkItemId = null;
    this.showModal.set(true);
  }

  protected save(): void {
    const projectPublicId = this.projectPublicId();
    if (!projectPublicId || !this.formNameAr.trim() || !this.formNameEn.trim()) {
      return;
    }
    if (this.modalMode() === 'create') {
      this.saveCreate(projectPublicId);
      return;
    }
    this.saveEdit(projectPublicId);
  }

  protected load(): void {
    const projectPublicId = this.projectPublicId();
    if (!projectPublicId) {
      this.loading.set(false);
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
        },
        error: (err) => {
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private loadProjectOptions(): void {
    this.projectsLoading.set(true);
    this.projectsApi
      .listPaged({ pageNumber: 1, pageSize: 100 })
      .pipe(
        finalize(() => this.projectsLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => this.projectOptions.set(result.items),
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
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
