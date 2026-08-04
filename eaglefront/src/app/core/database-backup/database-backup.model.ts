export type DatabaseBackupDeploymentMode = 'Local' | 'Cloud';
export type DatabaseBackupScheduleFrequency = 'Daily' | 'Weekly' | 'Custom';
export type DatabaseBackupCompressionLevel = 'None' | 'Low' | 'Medium' | 'High';
export type DatabaseBackupOperationType = 'Scheduled' | 'Manual';
export type DatabaseBackupStatus = 'InProgress' | 'Success' | 'Failed';

export interface DatabaseBackupStorageInfo {
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  usedPercent: number;
}

export interface DatabaseBackupSettingsDto {
  publicId: string | null;
  deploymentMode: DatabaseBackupDeploymentMode;
  storagePath: string;
  maxStoredFiles: number;
  autoDeleteEnabled: boolean;
  autoDeleteAfterDays: number;
  scheduleFrequency: DatabaseBackupScheduleFrequency;
  scheduleTime: string;
  scheduleDays: string | null;
  compressionLevel: DatabaseBackupCompressionLevel;
  encryptionEnabled: boolean;
  encryptionAlgorithm: string;
  hasEncryptionKey: boolean;
  storageInfo: DatabaseBackupStorageInfo | null;
}

export interface DatabaseBackupLogDto {
  publicId: string;
  startedAt: string;
  completedAt: string | null;
  operationType: DatabaseBackupOperationType;
  status: DatabaseBackupStatus;
  fileName: string | null;
  sizeBytes: number | null;
  errorMessage: string | null;
  canDownload: boolean;
}

export interface DatabaseBackupPickFolderResult {
  isSupported: boolean;
  cancelled: boolean;
  path: string | null;
}

export interface DatabaseBackupBrowseResult {
  currentPath: string;
  parentPath: string | null;
  isDriveRoot: boolean;
  directories: string[];
}

export interface DatabaseBackupRunResult {
  logPublicId: string;
  status: DatabaseBackupStatus;
  errorMessage: string | null;
}

export interface DatabaseBackupSettingsPayload {
  deploymentMode: DatabaseBackupDeploymentMode;
  storagePath: string;
  maxStoredFiles: number;
  autoDeleteEnabled: boolean;
  autoDeleteAfterDays: number;
  scheduleFrequency: DatabaseBackupScheduleFrequency;
  scheduleTime: string;
  scheduleDays: string | null;
  compressionLevel: DatabaseBackupCompressionLevel;
  encryptionEnabled: boolean;
  encryptionAlgorithm: string;
  encryptionKey: string | null;
}

export const DEPLOYMENT_MODE_OPTIONS = [
  { value: 'Local' as const, labelKey: 'databaseBackup.deploymentLocal' },
  { value: 'Cloud' as const, labelKey: 'databaseBackup.deploymentCloud' },
];

export const SCHEDULE_FREQUENCY_OPTIONS = [
  { value: 'Daily' as const, labelKey: 'databaseBackup.frequencyDaily' },
  { value: 'Weekly' as const, labelKey: 'databaseBackup.frequencyWeekly' },
  { value: 'Custom' as const, labelKey: 'databaseBackup.frequencyCustom' },
];

export const COMPRESSION_LEVEL_OPTIONS = [
  { value: 'None' as const, labelKey: 'databaseBackup.compressionNone' },
  { value: 'Low' as const, labelKey: 'databaseBackup.compressionLow' },
  { value: 'Medium' as const, labelKey: 'databaseBackup.compressionMedium' },
  { value: 'High' as const, labelKey: 'databaseBackup.compressionHigh' },
];

export const WEEK_DAY_OPTIONS = [
  { value: '0', labelKey: 'shell.profile.weekDay.sunday' },
  { value: '1', labelKey: 'shell.profile.weekDay.monday' },
  { value: '2', labelKey: 'shell.profile.weekDay.tuesday' },
  { value: '3', labelKey: 'shell.profile.weekDay.wednesday' },
  { value: '4', labelKey: 'shell.profile.weekDay.thursday' },
  { value: '5', labelKey: 'shell.profile.weekDay.friday' },
  { value: '6', labelKey: 'shell.profile.weekDay.saturday' },
] as const;

export const DEFAULT_STORAGE_PATH = String.raw`D:\Programming Projects\Web Applications\APIs\Eagle\Backups`;
