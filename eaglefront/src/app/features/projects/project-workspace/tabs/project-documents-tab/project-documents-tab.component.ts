import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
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
  ProjectDocumentFolderTreeNodeDto,
  ProjectDocumentListItemDto,
  ProjectDocumentVersionDto,
} from '../../../../../core/models/project.model';
import { ProjectDocumentStatus } from '../../../../../core/models/project.model';
import { ProjectDocumentsService } from '../../../../../core/projects/project-documents.service';
import { PROJECT_PERMISSIONS, authHasProjectPermission } from '../../../../../core/projects/project-permissions';
import { projectDocumentStatusLabel, resolveProjectWorkspaceError } from '../../../project.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  PROJECT_WORKSPACE_FIELD_ERRORS,
  arabicNameValidators,
  englishNameValidators,
  fileRequiredValidator,
} from '../../project-workspace-form.util';

@Component({
  selector: 'app-project-documents-tab',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent, NgTemplateOutlet],
  templateUrl: './project-documents-tab.component.html',
  styleUrl: './project-documents-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDocumentsTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProjectDocumentsService);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly folders = signal<ProjectDocumentFolderTreeNodeDto[]>([]);
  protected readonly documents = signal<ProjectDocumentListItemDto[]>([]);
  protected readonly versions = signal<ProjectDocumentVersionDto[]>([]);
  protected readonly selectedFolderId = signal<string | null>(null);
  protected readonly selectedDocId = signal<string | null>(null);
  protected readonly searchQuery = signal('');
  protected readonly showFolderModal = signal(false);
  protected readonly showUploadModal = signal(false);
  protected readonly showFolderFieldErrors = signal(false);
  protected readonly showUploadFieldErrors = signal(false);

  protected readonly folderForm = this.fb.nonNullable.group({
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
  });

  protected readonly uploadForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    file: [null as File | null, fileRequiredValidator()],
  });

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly selectedDocument = computed(() => {
    const id = this.selectedDocId();
    if (!id) {
      return null;
    }
    return this.documents().find((doc) => doc.publicId === id) ?? null;
  });

  protected readonly filteredDocuments = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const items = this.documents();
    if (!q) {
      return items;
    }
    return items.filter((doc) => doc.name.toLowerCase().includes(q));
  });

  protected readonly previewUrl = computed(() => {
    const doc = this.selectedDocument();
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!doc?.currentVersionPublicId || !projectPublicId) {
      return null;
    }
    const url = this.api.versionDownloadUrl(projectPublicId, doc.publicId, doc.currentVersionPublicId);
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  protected previewKind(fileName: string | null | undefined): 'pdf' | 'image' | 'other' {
    const name = (fileName ?? '').toLowerCase();
    if (name.endsWith('.pdf')) {
      return 'pdf';
    }
    if (/\.(png|jpe?g|gif|webp|bmp|svg)$/.test(name)) {
      return 'image';
    }
    return 'other';
  }

  constructor() {
    this.load();
  }

  protected folderName(f: ProjectDocumentFolderTreeNodeDto): string {
    return bilingualName(this.lang(), f.nameAr, f.nameEn);
  }

  protected statusLabel(s: number): string {
    return projectDocumentStatusLabel(s as never, this.i18n);
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.edit);
  }

  protected selectFolder(id: string | null): void {
    this.selectedFolderId.set(id);
    this.selectedDocId.set(null);
    this.versions.set([]);
    this.loadDocuments();
  }

  protected selectDocument(id: string): void {
    this.selectedDocId.set(id);
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.api
      .listVersions(projectPublicId, id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.versions.set(items),
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected openFolderModal(): void {
    clearFormValidationReveal(this.showFolderFieldErrors);
    this.folderForm.reset({ nameAr: '', nameEn: '' });
    this.showFolderModal.set(true);
  }

  protected openUploadModal(): void {
    clearFormValidationReveal(this.showUploadFieldErrors);
    this.uploadForm.reset({ name: '', file: null });
    this.showUploadModal.set(true);
  }

  protected saveFolder(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    if (this.folderForm.invalid) {
      revealFormValidationErrors(this.folderForm, this.showFolderFieldErrors);
      return;
    }
    const raw = this.folderForm.getRawValue();
    this.api
      .createFolder(projectPublicId, {
        parentFolderPublicId: this.selectedFolderId(),
        nameAr: raw.nameAr.trim(),
        nameEn: raw.nameEn.trim(),
        sortOrder: 0,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showFolderFieldErrors);
          this.showFolderModal.set(false);
          this.load();
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.uploadForm.controls.file.setValue(file);
    this.uploadForm.controls.file.markAsDirty();
    this.uploadForm.controls.file.updateValueAndValidity();
  }

  protected uploadDocument(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    if (this.uploadForm.invalid) {
      revealFormValidationErrors(this.uploadForm, this.showUploadFieldErrors);
      return;
    }
    const raw = this.uploadForm.getRawValue();
    const file = raw.file;
    if (!file) {
      return;
    }
    this.api
      .createDocument(projectPublicId, {
        folderPublicId: this.selectedFolderId(),
        name: raw.name.trim(),
        status: ProjectDocumentStatus.Active as never,
        file,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showUploadFieldErrors);
          this.showUploadModal.set(false);
          this.loadDocuments();
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected downloadVersion(versionPublicId: string): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    const docId = this.selectedDocId();
    if (!projectPublicId || !docId) {
      return;
    }
    window.open(this.api.versionDownloadUrl(projectPublicId, docId, versionPublicId), '_blank');
  }

  protected restoreVersion(versionPublicId: string): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    const docId = this.selectedDocId();
    if (!projectPublicId || !docId) {
      return;
    }
    this.api
      .restoreVersion(projectPublicId, docId, versionPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.selectDocument(docId),
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected loadDocuments(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.api
      .listDocuments(projectPublicId, { folderPublicId: this.selectedFolderId() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.documents.set(items),
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected load(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.loading.set(true);
    forkJoin({
      folders: this.api.listFolders(projectPublicId),
      documents: this.api.listDocuments(projectPublicId, {}),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ folders, documents }) => {
          this.folders.set(folders);
          this.documents.set(documents);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }
}
