import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import {
  ATTENDANCE_PERMISSIONS,
  authHasAttendancePermission,
} from '../../../core/hr/attendance-permissions';
import { AttendanceDevicesService } from '../../../core/hr/attendance-devices.service';
import { AttendanceImportsService } from '../../../core/hr/attendance-imports.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  AttendanceDeviceListItemDto,
  ZktAttendanceReadMethodDto,
  ZktAttendanceReadMode,
} from '../../../core/models/attendance-import.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { defaultAttendanceDateRange, pickDefaultBranchPublicId } from '../attendance.util';
import { resolveAttendanceImportError } from '../attendance-import.util';
import { FormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

type ImportTab = 'excel' | 'zkt';

@Component({
  selector: 'app-attendance-import-wizard',
  imports: [TranslatePipe, RouterLink, FormsModule, AppDateInputComponent],
  templateUrl: './attendance-import-wizard.component.html',
  styleUrls: ['./attendance-import-wizard.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceImportWizardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly importsApi = inject(AttendanceImportsService);
  private readonly devicesApi = inject(AttendanceDevicesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);

  private readonly defaultRange = defaultAttendanceDateRange();

  protected readonly tab = signal<ImportTab>('excel');
  protected readonly branchId = signal('');
  protected readonly fromDate = signal(this.defaultRange.from);
  protected readonly toDate = signal(this.defaultRange.to);
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly deviceId = signal('');
  protected readonly devices = signal<AttendanceDeviceListItemDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly probing = signal(false);
  protected readonly pullMethods = signal<ZktAttendanceReadMethodDto[]>([]);
  protected readonly selectedReadMode = signal<ZktAttendanceReadMode>('auto');

  protected readonly lang = computed(() => this.i18n.lang());

  constructor() {
    effect(() => {
      if (!this.hasImportPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('attendanceImport.noImportPermission'), 'attendance-import-wizard-perm-0');
      }
    });

    afterNextRender(() => {
      this.branchLookup.getLookup().subscribe({
        next: (list) => {
          this.branches.set(list);
          const def = pickDefaultBranchPublicId(list);
          if (def) {
            this.branchId.set(def);
            this.loadDevices(def);
          }
        },
      });
    });
  }

  protected hasImportPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.import);
  }

  protected setTab(t: ImportTab): void {
    this.tab.set(t);
    this.pullMethods.set([]);
  }

  protected onBranchChange(value: string): void {
    this.branchId.set(value);
    this.pullMethods.set([]);
    this.loadDevices(value);
  }

  protected onDeviceChange(value: string): void {
    this.deviceId.set(value);
    this.pullMethods.set([]);
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.selectedFile.set(file);
  }

  protected readModeLabel(mode: ZktAttendanceReadMode): string {
    return this.i18n.translate(`attendanceImport.readMode.${mode}`);
  }

  protected readModeHint(mode: ZktAttendanceReadMode): string {
    return this.i18n.translate(`attendanceImport.readModeHint.${mode}`);
  }

  protected methodSummary(m: ZktAttendanceReadMethodDto): string {
    if (!m.succeeded) {
      return m.error?.trim() || this.i18n.translate('attendanceImport.probeFailed');
    }
    return this.i18n.translate('attendanceImport.probeSummary', {
      inRange: m.punchesInRange,
      total: m.totalPunches,
      min: m.minDate ?? '—',
      max: m.maxDate ?? '—',
    });
  }

  protected probeMethods(): void {
    if (!this.hasImportPermission()) {
      return;
    }
    const dev = this.deviceId().trim();
    if (!dev) {
      this.error.set(this.i18n.translate('attendanceImport.deviceRequired'));
      return;
    }

    this.probing.set(true);
    this.pullMethods.set([]);

    this.importsApi
      .probePullOptions(dev, this.fromDate(), this.toDate())
      .pipe(finalize(() => this.probing.set(false)))
      .subscribe({
        next: (methods) => {
          this.pullMethods.set(methods);
          const best =
            methods.find((m) => m.mode === 'auto' && m.punchesInRange > 0) ??
            methods
              .filter((m) => m.succeeded && m.punchesInRange > 0)
              .sort((a, b) => b.punchesInRange - a.punchesInRange)[0] ??
            methods.find((m) => m.mode === 'auto') ??
            methods[0];
          if (best) {
            this.selectedReadMode.set(best.mode);
          }
        },
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  protected submit(): void {
    if (!this.hasImportPermission()) {
      return;
    }
    const branch = this.branchId().trim();
    if (!branch) {
      this.error.set(this.i18n.translate('attendanceImport.branchRequired'));
      return;
    }

    this.loading.set(true);
    const done = (id: string) => {
      void this.router.navigate(['/app/hr/attendance-imports', id]);
    };

    if (this.tab() === 'excel') {
      const file = this.selectedFile();
      if (!file) {
        this.loading.set(false);
        this.error.set(this.i18n.translate('attendanceImport.fileRequired'));
        return;
      }
      this.importsApi
        .uploadExcel(branch, this.fromDate(), this.toDate(), file)
        .pipe(finalize(() => this.loading.set(false)))
        .subscribe({
          next: done,
          error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
        });
      return;
    }

    const dev = this.deviceId().trim();
    if (!dev) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('attendanceImport.deviceRequired'));
      return;
    }

    // Probe is optional; default pull mode is auto (best of buffered/direct).
    const mode = this.pullMethods().length > 0 ? this.selectedReadMode() : 'auto';
    this.importsApi
      .pullFromDevice(dev, this.fromDate(), this.toDate(), mode)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: done,
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  private loadDevices(branchPublicId: string): void {
    if (!branchPublicId) {
      this.devices.set([]);
      return;
    }
    this.devicesApi.listPaged({ pageNumber: 1, pageSize: 100, branchPublicId }).subscribe({
      next: (page) => {
        this.devices.set(page.items.filter((d) => d.isActive));
        if (page.items.length > 0 && !this.deviceId()) {
          this.deviceId.set(page.items[0]!.publicId);
        }
      },
    });
  }
}
