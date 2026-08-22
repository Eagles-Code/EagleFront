import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProjectListItemDto } from '../../../core/models/project.model';
import { ProjectsService } from '../../../core/projects/projects.service';
import { projectDisplayName, resolveProjectWorkspaceError } from '../project.util';

@Component({
  selector: 'app-project-scope-picker',
  imports: [TranslatePipe, FormsModule],
  templateUrl: './project-scope-picker.component.html',
  styleUrl: './project-scope-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectScopePickerComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly projectsApi = inject(ProjectsService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly projectOptions = signal<ProjectListItemDto[]>([]);
  protected readonly selectedProjectId = signal('');

  protected readonly titleKey = computed(
    () => (this.route.snapshot.data['pickerTitleKey'] as string) ?? 'projectWorkspace.selectProject',
  );
  protected readonly subtitleKey = computed(
    () => (this.route.snapshot.data['pickerSubtitleKey'] as string) ?? 'projectScopePicker.selectProjectHint',
  );
  protected readonly basePath = computed(
    () => (this.route.snapshot.data['pickerBasePath'] as string) ?? 'projects',
  );

  constructor() {
    this.projectsApi
      .listPaged({ pageNumber: 1, pageSize: 500 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.projectOptions.set(result.items ?? []);
          this.loading.set(false);
        },
        error: (err) => {
          this.loadError.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  protected readonly lang = computed(() => this.i18n.lang());

  protected projectLabel(project: ProjectListItemDto): string {
    return projectDisplayName(project, this.lang());
  }

  protected onProjectChange(publicId: string): void {
    this.selectedProjectId.set(publicId);
    if (publicId) {
      void this.router.navigate(['/app/projects', this.basePath(), publicId]);
    }
  }
}
