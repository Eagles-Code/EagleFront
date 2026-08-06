import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { EmployeeAttachmentsService } from '../../../../core/hr/employee-attachments.service';
import {
  EMPLOYEE_PERMISSIONS,
  authHasEmployeePermission,
} from '../../../../core/hr/employee-permissions';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { EmployeeAttachmentDto } from '../../../../core/models/employee-attachment.model';
import { formatEmployeeDate, formatFileSize, resolveEmployeeDocumentsError } from '../../employee.util';

@Component({
  selector: 'app-employee-documents-tab',
  imports: [TranslatePipe],
  templateUrl: './employee-documents-tab.component.html',
  styleUrls: ['./employee-documents-tab.component.scss', '../../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeDocumentsTabComponent {
  readonly employeePublicId = input.required<string>();
  readonly canUpload = input(false);

  readonly uploaded = output<void>();
  readonly uploadFailed = output<string>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly api = inject(EmployeeAttachmentsService);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly uploading = signal(false);
  protected readonly items = signal<EmployeeAttachmentDto[]>([]);
  protected readonly displayName = signal('');
  protected readonly busyId = signal<string | null>(null);

  protected readonly formatFileSize = formatFileSize;
  protected readonly formatEmployeeDate = formatEmployeeDate;

  constructor() {
    effect(() => {
      const pid = this.employeePublicId();
      if (pid) {
        this.load(pid);
      }
    });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected canDelete(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.delete);
  }

  protected onFileSelected(event: Event): void {
    if (!this.canUpload()) {
      return;
    }
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) {
      return;
    }
    const pid = this.employeePublicId();
    this.uploading.set(true);
    this.api
      .upload(pid, file, this.displayName() || null)
      .pipe(
        finalize(() => this.uploading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.displayName.set('');
          this.load(pid);
          this.uploaded.emit();
        },
        error: (err: unknown) => this.uploadFailed.emit(resolveEmployeeDocumentsError(err, this.i18n)),
      });
  }

  protected download(att: EmployeeAttachmentDto): void {
    const pid = this.employeePublicId();
    this.busyId.set(att.publicId);
    this.api
      .download(pid, att.publicId)
      .pipe(
        finalize(() => this.busyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = att.fileName;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err: unknown) => this.uploadFailed.emit(resolveEmployeeDocumentsError(err, this.i18n)),
      });
  }

  protected remove(att: EmployeeAttachmentDto): void {
    if (!this.canDelete()) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('employeeDocuments.confirmDelete'))) {
      return;
    }
    const pid = this.employeePublicId();
    this.busyId.set(att.publicId);
    this.api
      .delete(pid, att.publicId)
      .pipe(
        finalize(() => this.busyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.load(pid),
        error: (err: unknown) => this.uploadFailed.emit(resolveEmployeeDocumentsError(err, this.i18n)),
      });
  }

  private load(employeePublicId: string): void {
    this.loading.set(true);
    this.api
      .list(employeePublicId)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (list) => this.items.set(list),
        error: (err: unknown) => this.uploadFailed.emit(resolveEmployeeDocumentsError(err, this.i18n)),
      });
  }
}
