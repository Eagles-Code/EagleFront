import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import {
  ATTENDANCE_PERMISSIONS,
  authHasAttendancePermission,
} from '../../../core/hr/attendance-permissions';
import { AttendanceDevicesService } from '../../../core/hr/attendance-devices.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AttendanceDeviceListItemDto } from '../../../core/models/attendance-import.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { pickDefaultBranchPublicId } from '../attendance.util';
import { resolveAttendanceImportError } from '../attendance-import.util';

@Component({
  selector: 'app-attendance-devices',
  imports: [TranslatePipe, RouterLink, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './attendance-devices.component.html',
  styleUrls: ['./attendance-devices.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceDevicesComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(AttendanceDevicesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly fb = inject(FormBuilder);

  protected readonly branchId = signal('');
  protected readonly devices = signal<AttendanceDeviceListItemDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    ipAddress: ['', Validators.required],
    port: [4370, [Validators.required, Validators.min(1)]],
    commKey: [0],
    isActive: [true],
  });

  constructor() {
    afterNextRender(() => {
      this.branchLookup.getLookup().subscribe({
        next: (list) => {
          this.branches.set(list);
          const def = pickDefaultBranchPublicId(list);
          if (def) {
            this.branchId.set(def);
            this.load();
          }
        },
      });
    });
  }

  protected hasEditPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.edit);
  }

  protected load(): void {
    const branch = this.branchId().trim();
    if (!branch) {
      return;
    }
    this.loading.set(true);
    this.api
      .listPaged({ pageNumber: 1, pageSize: 100, branchPublicId: branch })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (page) => this.devices.set(page.items),
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  protected onBranchChange(value: string): void {
    this.branchId.set(value);
    this.load();
  }

  protected startEdit(d: AttendanceDeviceListItemDto): void {
    this.editingId.set(d.publicId);
    this.form.patchValue({
      name: d.name,
      ipAddress: d.ipAddress,
      port: d.port,
      commKey: d.commKey,
      isActive: d.isActive,
    });
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
    this.showFieldErrors.set(false);
    this.form.reset({ name: '', ipAddress: '', port: 4370, commKey: 0, isActive: true });
  }

  protected save(): void {
    if (!this.hasEditPermission() || this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      if (this.form.invalid) {
        this.showFieldErrors.set(true);
      }
      return;
    }
    this.showFieldErrors.set(false);
    const branch = this.branchId().trim();
    const v = this.form.getRawValue();
    const payload = {
      branchPublicId: branch,
      name: v.name.trim(),
      ipAddress: v.ipAddress.trim(),
      port: v.port,
      commKey: v.commKey,
      isActive: v.isActive,
    };
    this.loading.set(true);
    const editId = this.editingId();
    if (editId) {
      this.api
        .update(editId, payload)
        .pipe(finalize(() => this.loading.set(false)))
        .subscribe({
          next: () => {
            this.cancelEdit();
            this.load();
          },
          error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
        });
    } else {
      this.api
        .create(payload)
        .pipe(finalize(() => this.loading.set(false)))
        .subscribe({
          next: () => {
            this.form.reset({ name: '', ipAddress: '', port: 4370, commKey: 0, isActive: true });
            this.load();
          },
          error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
        });
    }
  }

  protected testConnection(publicId: string): void {
    this.api.testConnection(publicId).subscribe({
      next: () => this.load(),
      error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
    });
  }

  protected deleteDevice(publicId: string): void {
    if (!this.hasEditPermission()) {
      return;
    }
    this.api.delete(publicId).subscribe({
      next: () => this.load(),
      error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
    });
  }
}
