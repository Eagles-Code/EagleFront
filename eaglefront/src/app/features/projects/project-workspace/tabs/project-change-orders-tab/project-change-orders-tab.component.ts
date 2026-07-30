import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../../../core/forms/form-field-footer.component';
import { createToastErrorSignal } from '../../../../../core/ui/transient-message.util';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';
import type {
  ProjectChangeRequestListItemDto,
  ProjectDocumentListItemDto,
} from '../../../../../core/models/project.model';
import { ProjectChangeRequestStatus } from '../../../../../core/models/project.model';
import { ProjectChangeRequestsService } from '../../../../../core/projects/project-change-requests.service';
import { ProjectDocumentsService } from '../../../../../core/projects/project-documents.service';
import { PROJECT_CHANGE_REQUEST_PERMISSIONS, authCanCreateOrEditProjectResource, authHasProjectPermission } from '../../../../../core/projects/project-permissions';
import { projectChangeRequestStatusLabel, resolveProjectWorkspaceError } from '../../../project.util';
import { workspaceProjectPublicId } from '../../project-workspace-tab.util';
import { PROJECT_WORKSPACE_FIELD_ERRORS, requiredTrimmedTextValidator } from '../../project-workspace-form.util';

@Component({
  selector: 'app-project-change-orders-tab',
  imports: [TranslatePipe, DecimalPipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './project-change-orders-tab.component.html',
  styleUrl: './project-change-orders-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectChangeOrdersTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProjectChangeRequestsService);
  private readonly documentsApi = inject(ProjectDocumentsService);

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly actionError = signal<string | null>(null);
  protected readonly rows = signal<ProjectChangeRequestListItemDto[]>([]);
  protected readonly relatedDocs = signal<ProjectDocumentListItemDto[]>([]);
  protected readonly showModal = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);

  protected readonly createForm = this.fb.nonNullable.group({
    title: ['', requiredTrimmedTextValidator()],
    description: [''],
    financialImpact: [0],
    scheduleImpactDays: [0, Validators.min(0)],
  });

  protected readonly totalImpact = computed(() =>
    this.rows().reduce((sum, r) => sum + (r.financialImpact ?? 0), 0),
  );

  protected readonly pendingCount = computed(() =>
    this.rows().filter((r) => r.status === ProjectChangeRequestStatus.PendingApproval).length,
  );

  protected readonly approvedCount = computed(() =>
    this.rows().filter((r) => r.status === ProjectChangeRequestStatus.Approved).length,
  );

  constructor() {
    this.load();
  }

  protected statusLabel(s: number): string {
    return projectChangeRequestStatusLabel(s as never, this.i18n);
  }

  protected statusBadgeClass(s: number): string {
    switch (s) {
      case ProjectChangeRequestStatus.Approved:
        return 'pws-badge--success';
      case ProjectChangeRequestStatus.PendingApproval:
        return 'pws-badge--warning';
      case ProjectChangeRequestStatus.Rejected:
      case ProjectChangeRequestStatus.Cancelled:
        return 'pws-badge--danger';
      default:
        return 'pws-badge--muted';
    }
  }

  protected canCreate(): boolean {
    return authCanCreateOrEditProjectResource(
      this.auth,
      PROJECT_CHANGE_REQUEST_PERMISSIONS.create,
      PROJECT_CHANGE_REQUEST_PERMISSIONS.edit,
    );
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_CHANGE_REQUEST_PERMISSIONS.edit);
  }

  protected canApprove(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_CHANGE_REQUEST_PERMISSIONS.approve);
  }

  protected openCreate(): void {
    clearFormValidationReveal(this.showFieldErrors);
    this.actionError.set(null);
    this.createForm.reset({
      title: '',
      description: '',
      financialImpact: 0,
      scheduleImpactDays: 0,
    });
    this.showModal.set(true);
  }

  protected save(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      this.actionError.set(this.i18n.translate('projectWorkspace.errorMissingProject'));
      return;
    }
    if (!this.canCreate()) {
      this.actionError.set(this.i18n.translate('projectWorkspace.errorForbidden'));
      return;
    }
    if (this.createForm.invalid) {
      revealFormValidationErrors(this.createForm, this.showFieldErrors);
      return;
    }
    const raw = this.createForm.getRawValue();
    this.saving.set(true);
    this.actionError.set(null);
    this.api
      .create(projectPublicId, {
        title: raw.title.trim(),
        description: raw.description.trim() || null,
        financialImpact: raw.financialImpact || null,
        scheduleImpactDays: raw.scheduleImpactDays > 0 ? raw.scheduleImpactDays : null,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showFieldErrors);
          this.actionError.set(null);
          this.showModal.set(false);
          this.refreshRows(projectPublicId);
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected submit(id: string): void {
    this.run((pid) => this.api.submit(pid, id));
  }

  protected approve(id: string): void {
    this.run((pid) => this.api.approve(pid, id));
  }

  protected reject(id: string): void {
    this.run((pid) => this.api.reject(pid, id));
  }

  private run(fn: (pid: string) => ReturnType<ProjectChangeRequestsService['submit']>): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    fn(projectPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actionError.set(null);
          this.load();
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected load(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('projectWorkspace.errorMissingProject'));
      return;
    }
    this.loading.set(true);
    this.api
      .list(projectPublicId)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (changes) => {
          this.rows.set(changes);
          this.loadRelatedDocuments(projectPublicId);
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private refreshRows(projectPublicId: string): void {
    this.api
      .list(projectPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (changes) => this.rows.set(changes),
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private loadRelatedDocuments(projectPublicId: string): void {
    this.documentsApi
      .listDocuments(projectPublicId, {})
      .pipe(
        catchError(() => of([] as ProjectDocumentListItemDto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((documents) => {
        this.relatedDocs.set(
          [...documents]
            .sort((a, b) => (b.uploadedAt ?? '').localeCompare(a.uploadedAt ?? ''))
            .slice(0, 8),
        );
      });
  }

  protected readonly ChangeStatus = ProjectChangeRequestStatus;
}
