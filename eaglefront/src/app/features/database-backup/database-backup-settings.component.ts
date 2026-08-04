import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { DatabaseBackupService } from '../../core/database-backup/database-backup.service';
import {
  COMPRESSION_LEVEL_OPTIONS,
  DEFAULT_STORAGE_PATH,
  DEPLOYMENT_MODE_OPTIONS,
  SCHEDULE_FREQUENCY_OPTIONS,
  WEEK_DAY_OPTIONS,
  type DatabaseBackupLogDto,
  type DatabaseBackupSettingsDto,
  type DatabaseBackupStorageInfo,
} from '../../core/database-backup/database-backup.model';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { buildEaglePermissionCode } from '../../core/permissions/permission-catalog';
import { toastPermissionWarning } from '../../core/ui/toast-feedback.util';
import { ToastService } from '../../core/ui/toast.service';
import { createToastErrorSignal } from '../../core/ui/transient-message.util';

@Component({
  selector: 'app-database-backup-settings',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './database-backup-settings.component.html',
  styleUrls: ['../accounting-reports/rep-shared.scss', './database-backup-settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatabaseBackupSettingsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly backupApi = inject(DatabaseBackupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly backingUp = signal(false);
  protected readonly logsLoading = signal(false);
  protected readonly logs = signal<DatabaseBackupLogDto[]>([]);
  protected readonly storageInfo = signal<DatabaseBackupStorageInfo | null>(null);
  protected readonly pickingFolder = signal(false);
  protected readonly browseOpen = signal(false);
  protected readonly browsePath = signal('');
  protected readonly browseParentPath = signal<string | null>(null);
  protected readonly browseIsDriveRoot = signal(false);
  protected readonly browseDirectories = signal<string[]>([]);

  protected readonly deploymentModeOptions = DEPLOYMENT_MODE_OPTIONS;
  protected readonly scheduleFrequencyOptions = SCHEDULE_FREQUENCY_OPTIONS;
  protected readonly compressionLevelOptions = COMPRESSION_LEVEL_OPTIONS;
  protected readonly weekDayOptions = WEEK_DAY_OPTIONS;

  private initialSnapshot: DatabaseBackupSettingsDto | null = null;
  protected readonly selectedScheduleDays = signal<Set<string>>(new Set());

  protected readonly form = this.fb.nonNullable.group({
    deploymentMode: ['Local' as 'Local' | 'Cloud'],
    storagePath: [DEFAULT_STORAGE_PATH],
    maxStoredFiles: [14],
    autoDeleteEnabled: [true],
    autoDeleteAfterDays: [30],
    scheduleFrequency: ['Daily' as 'Daily' | 'Weekly' | 'Custom'],
    scheduleTime: ['02:00'],
    compressionLevel: ['Medium' as 'None' | 'Low' | 'Medium' | 'High'],
    encryptionEnabled: [false],
    encryptionAlgorithm: ['AES256'],
    encryptionKey: [''],
  });

  protected readonly isLocal = computed(() => this.form.controls.deploymentMode.value === 'Local');
  protected readonly isCustomSchedule = computed(() => this.form.controls.scheduleFrequency.value === 'Custom');

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('databaseBackup.noPermission'), 'db-backup-perm');
      }
    });

    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: () => this.load(), error: () => this.load() });
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.settings', 'View'));
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.settings', 'Edit'));
  }

  protected hasExportPermission(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.settings', 'Export'));
  }

  protected selectDeploymentMode(value: 'Local' | 'Cloud'): void {
    if (!this.hasEditPermission()) return;
    this.form.controls.deploymentMode.setValue(value);
  }

  protected selectScheduleFrequency(value: 'Daily' | 'Weekly' | 'Custom'): void {
    if (!this.hasEditPermission()) return;
    this.form.controls.scheduleFrequency.setValue(value);
  }

  protected isScheduleDaySelected(day: string): boolean {
    return this.selectedScheduleDays().has(day);
  }

  protected toggleScheduleDay(day: string): void {
    if (!this.hasEditPermission()) return;
    const next = new Set(this.selectedScheduleDays());
    if (next.has(day)) {
      next.delete(day);
    } else {
      next.add(day);
    }
    this.selectedScheduleDays.set(next);
  }

  protected cancel(): void {
    if (this.initialSnapshot) {
      this.patchFromDto(this.initialSnapshot);
    }
  }

  protected save(): void {
    if (!this.hasEditPermission()) return;
    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.backupApi
      .saveSettings({
        deploymentMode: raw.deploymentMode,
        storagePath: raw.storagePath,
        maxStoredFiles: raw.maxStoredFiles,
        autoDeleteEnabled: raw.autoDeleteEnabled,
        autoDeleteAfterDays: raw.autoDeleteAfterDays,
        scheduleFrequency: raw.scheduleFrequency,
        scheduleTime: raw.scheduleTime,
        scheduleDays: this.buildScheduleDaysCsv(),
        compressionLevel: raw.compressionLevel,
        encryptionEnabled: raw.encryptionEnabled,
        encryptionAlgorithm: raw.encryptionAlgorithm,
        encryptionKey: raw.encryptionKey.trim() ? raw.encryptionKey : null,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('databaseBackup.saveError'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((dto) => {
        if (!dto) return;
        this.initialSnapshot = dto;
        this.patchFromDto(dto);
        this.toast.success(this.i18n.translate('databaseBackup.saved'));
      });
  }

  protected runBackup(): void {
    if (!this.hasEditPermission()) return;
    this.backingUp.set(true);
    this.backupApi
      .runBackup()
      .pipe(
        finalize(() => this.backingUp.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('databaseBackup.backupError'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result) return;
        if (result.status === 'Success') {
          this.toast.success(this.i18n.translate('databaseBackup.backupStarted'));
        } else {
          this.toast.error(result.errorMessage ?? this.i18n.translate('databaseBackup.backupFailed'));
        }
        this.refreshLogs();
        this.reloadStorageInfo();
      });
  }

  protected refreshLogs(): void {
    if (!this.hasViewPermission()) return;
    this.logsLoading.set(true);
    this.backupApi
      .listLogs(5)
      .pipe(
        finalize(() => this.logsLoading.set(false)),
        catchError(() => of([] as DatabaseBackupLogDto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.logs.set(items));
  }

  protected chooseStoragePath(): void {
    if (!this.hasEditPermission() || !this.isLocal()) return;
    this.pickingFolder.set(true);
    this.toast.info(this.i18n.translate('databaseBackup.pickingFolder'));
    this.backupApi
      .pickFolder(this.form.controls.storagePath.value)
      .pipe(
        finalize(() => this.pickingFolder.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('databaseBackup.pickFolderError'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result) return;
        if (!result.isSupported) {
          this.openBrowseFallback();
          return;
        }
        if (!result.cancelled && result.path) {
          this.form.controls.storagePath.setValue(result.path);
        }
      });
  }

  protected openBrowseFallback(): void {
    if (!this.hasEditPermission() || !this.isLocal()) return;
    this.browseOpen.set(true);
    const current = this.form.controls.storagePath.value?.trim();
    this.loadBrowse(current || null);
  }

  protected navigateBrowseUp(): void {
    const parent = this.browseParentPath();
    if (parent === null) return;
    this.loadBrowse(parent === '__roots__' ? '__roots__' : parent);
  }

  protected selectBrowseDirectory(name: string): void {
    if (this.browseIsDriveRoot()) {
      const drivePath = name.endsWith(':') ? `${name}\\` : name;
      this.loadBrowse(drivePath);
      return;
    }

    const base = this.browsePath().replace(/[\\/]+$/, '');
    const separator = base.includes('/') ? '/' : '\\';
    this.loadBrowse(`${base}${separator}${name}`);
  }

  protected applyBrowsePath(): void {
    if (this.browseIsDriveRoot()) {
      return;
    }
    const selected = this.browsePath().trim();
    if (!selected) {
      return;
    }
    this.form.controls.storagePath.setValue(selected);
    this.browseOpen.set(false);
  }

  protected browsePathLabel(): string {
    if (this.browseIsDriveRoot()) {
      return this.i18n.translate('databaseBackup.drivesRoot');
    }
    return this.browsePath() || '—';
  }

  protected canSelectBrowsePath(): boolean {
    return !this.browseIsDriveRoot() && !!this.browsePath().trim();
  }

  protected storagePathLabel(): string {
    const path = this.form.controls.storagePath.value?.trim();
    return path || this.i18n.translate('databaseBackup.choosePathPlaceholder');
  }

  protected closeBrowse(): void {
    this.browseOpen.set(false);
  }

  protected downloadLog(row: DatabaseBackupLogDto): void {
    if (!row.canDownload || !this.hasExportPermission()) return;
    this.backupApi.download(row.publicId, row.fileName ?? 'backup.bak').pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  protected formatDateTime(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(this.i18n.lang() === 'en' ? 'en-GB' : 'ar-EG');
  }

  protected formatSize(bytes: number | null | undefined): string {
    if (bytes == null || bytes <= 0) return '—';
    const gb = bytes / (1024 ** 3);
    if (gb >= 1) return `${gb.toFixed(1)} GB`;
    const mb = bytes / (1024 ** 2);
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.round(bytes / 1024)} KB`;
  }

  protected operationLabel(row: DatabaseBackupLogDto): string {
    return row.operationType === 'Manual'
      ? this.i18n.translate('databaseBackup.operationManual')
      : this.i18n.translate('databaseBackup.operationScheduled');
  }

  protected statusLabel(row: DatabaseBackupLogDto): string {
    switch (row.status) {
      case 'Failed':
        return this.i18n.translate('databaseBackup.statusFailed');
      case 'InProgress':
        return this.i18n.translate('databaseBackup.statusInProgress');
      default:
        return this.i18n.translate('databaseBackup.statusSuccess');
    }
  }

  protected storageSummary(): string {
    const info = this.storageInfo();
    if (!info) return '—';
    const usedGb = (info.usedBytes / (1024 ** 3)).toFixed(0);
    const totalGb = (info.totalBytes / (1024 ** 3)).toFixed(0);
    return this.i18n.translate('databaseBackup.storageUsed', {
      used: String(info.usedPercent),
      usedGb,
      totalGb,
    });
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    forkJoin({
      settings: this.backupApi.getSettings().pipe(catchError(() => of(null))),
      logs: this.backupApi.listLogs(5).pipe(catchError(() => of([] as DatabaseBackupLogDto[]))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('databaseBackup.loadError'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result?.settings) return;
        this.initialSnapshot = result.settings;
        this.patchFromDto(result.settings);
        this.logs.set(result.logs);
      });
  }

  private patchFromDto(dto: DatabaseBackupSettingsDto): void {
    this.form.patchValue({
      deploymentMode: dto.deploymentMode,
      storagePath: dto.storagePath || DEFAULT_STORAGE_PATH,
      maxStoredFiles: dto.maxStoredFiles,
      autoDeleteEnabled: dto.autoDeleteEnabled,
      autoDeleteAfterDays: dto.autoDeleteAfterDays,
      scheduleFrequency: dto.scheduleFrequency,
      scheduleTime: dto.scheduleTime,
      compressionLevel: dto.compressionLevel,
      encryptionEnabled: dto.encryptionEnabled,
      encryptionAlgorithm: dto.encryptionAlgorithm,
      encryptionKey: '',
    });
    this.selectedScheduleDays.set(this.parseScheduleDays(dto.scheduleDays));
    this.storageInfo.set(dto.storageInfo);
  }

  private reloadStorageInfo(): void {
    this.backupApi
      .getSettings()
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((dto) => {
        if (dto) {
          this.storageInfo.set(dto.storageInfo);
        }
      });
  }

  private loadBrowse(path: string | null): void {
    this.backupApi
      .browse(path)
      .pipe(
        catchError(() =>
          of({
            currentPath: '',
            parentPath: null,
            isDriveRoot: true,
            directories: [] as string[],
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.browsePath.set(result.currentPath);
        this.browseParentPath.set(result.parentPath);
        this.browseIsDriveRoot.set(result.isDriveRoot);
        this.browseDirectories.set(result.directories);
      });
  }

  private buildScheduleDaysCsv(): string | null {
    const freq = this.form.controls.scheduleFrequency.value;
    if (freq === 'Daily') return null;
    const days = [...this.selectedScheduleDays()].sort((a, b) => Number(a) - Number(b));
    return days.length ? days.join(',') : null;
  }

  private parseScheduleDays(value: string | null | undefined): Set<string> {
    const selected = new Set<string>();
    if (!value?.trim()) return selected;
    for (const part of value.split(',')) {
      const trimmed = part.trim();
      if (trimmed) selected.add(trimmed);
    }
    return selected;
  }
}
