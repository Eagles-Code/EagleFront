import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { ProjectDetailDto } from '../../../../core/models/project.model';
import {
  PROJECT_PERMISSIONS,
  authHasProjectPermission,
} from '../../../../core/projects/project-permissions';
import { ProjectsService } from '../../../../core/projects/projects.service';
import { projectStatusLabel, resolveProjectListError } from '../../project.util';
import { ProjectWorkspaceExportMenuComponent } from '../project-workspace-export-menu/project-workspace-export-menu.component';

interface WorkspaceTab {
  path: string;
  labelKey: string;
  icon: string;
}

@Component({
  selector: 'app-project-workspace-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe, DecimalPipe, ProjectWorkspaceExportMenuComponent],
  templateUrl: './project-workspace-shell.component.html',
  styleUrls: ['./project-workspace-shell.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectWorkspaceShellComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly project = signal<ProjectDetailDto | null>(null);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');
  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly projectName = computed(() => {
    const p = this.project();
    if (!p) {
      return '';
    }
    return this.lang() === 'en'
      ? p.nameEn?.trim() || p.nameAr?.trim() || p.code
      : p.nameAr?.trim() || p.nameEn?.trim() || p.code;
  });

  protected readonly tabs: WorkspaceTab[] = [
    { path: 'overview', labelKey: 'projectWorkspace.tabOverview', icon: 'dashboard' },
    { path: 'work-items', labelKey: 'projectWorkspace.tabWbs', icon: 'account_tree' },
    { path: 'tasks', labelKey: 'projectWorkspace.tabTasks', icon: 'view_kanban' },
    { path: 'budget', labelKey: 'projectWorkspace.tabBudget', icon: 'payments' },
    { path: 'timesheets', labelKey: 'projectWorkspace.tabTimesheets', icon: 'schedule' },
    { path: 'subcontracts', labelKey: 'projectWorkspace.tabSubcontracts', icon: 'handshake' },
    { path: 'change-requests', labelKey: 'projectWorkspace.tabChangeRequests', icon: 'edit_note' },
    { path: 'billing', labelKey: 'projectWorkspace.tabBilling', icon: 'receipt_long' },
    { path: 'documents', labelKey: 'projectWorkspace.tabDocuments', icon: 'folder_open' },
  ];

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadProject());
  }

  protected statusLabel(status: number): string {
    return projectStatusLabel(status as never, this.i18n);
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.edit);
  }

  private loadProject(): void {
    const id = this.publicId();
    if (!id) {
      this.error.set(this.i18n.translate('projectWorkspace.errorMissingProject'));
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.projectsApi
      .getByPublicId(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.project.set(detail);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(resolveProjectListError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }
}
