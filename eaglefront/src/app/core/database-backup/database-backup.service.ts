import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  DatabaseBackupBrowseResult,
  DatabaseBackupLogDto,
  DatabaseBackupPickFolderResult,
  DatabaseBackupRunResult,
  DatabaseBackupSettingsDto,
  DatabaseBackupSettingsPayload,
} from './database-backup.model';

function readString(raw: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = raw[key];
    if (value !== null && value !== undefined && value !== '') {
      return String(value);
    }
  }
  return '';
}

function readNullableString(raw: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = raw[key];
    if (value === null || value === undefined) {
      continue;
    }
    const text = String(value);
    return text.length ? text : null;
  }
  return null;
}

function readNumber(raw: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return 0;
}

function readBool(raw: Record<string, unknown>, ...keys: string[]): boolean {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === 'boolean') {
      return value;
    }
    if (value === 'true' || value === 'True' || value === 1) {
      return true;
    }
    if (value === 'false' || value === 'False' || value === 0) {
      return false;
    }
  }
  return false;
}

function enumName(raw: Record<string, unknown>, ...keys: string[]): string {
  const value = readString(raw, ...keys);
  if (!value) {
    return '';
  }
  if (/^\d+$/.test(value)) {
    return value;
  }
  return value;
}

function mapDeploymentMode(raw: Record<string, unknown>): DatabaseBackupSettingsDto['deploymentMode'] {
  const value = enumName(raw, 'deploymentMode', 'DeploymentMode');
  if (value === '2' || value.toLowerCase() === 'cloud') {
    return 'Cloud';
  }
  return 'Local';
}

function mapScheduleFrequency(raw: Record<string, unknown>): DatabaseBackupSettingsDto['scheduleFrequency'] {
  const value = enumName(raw, 'scheduleFrequency', 'ScheduleFrequency');
  if (value === '2' || value.toLowerCase() === 'weekly') {
    return 'Weekly';
  }
  if (value === '3' || value.toLowerCase() === 'custom') {
    return 'Custom';
  }
  return 'Daily';
}

function mapCompressionLevel(raw: Record<string, unknown>): DatabaseBackupSettingsDto['compressionLevel'] {
  const value = enumName(raw, 'compressionLevel', 'CompressionLevel');
  switch (value.toLowerCase()) {
    case '1':
    case 'none':
      return 'None';
    case '2':
    case 'low':
      return 'Low';
    case '4':
    case 'high':
      return 'High';
    default:
      return 'Medium';
  }
}

function mapOperationType(raw: Record<string, unknown>): DatabaseBackupLogDto['operationType'] {
  const value = enumName(raw, 'operationType', 'OperationType');
  return value === '2' || value.toLowerCase() === 'manual' ? 'Manual' : 'Scheduled';
}

function mapStatus(raw: Record<string, unknown>): DatabaseBackupLogDto['status'] {
  const value = enumName(raw, 'status', 'Status');
  if (value === '1' || value.toLowerCase() === 'inprogress') {
    return 'InProgress';
  }
  if (value === '3' || value.toLowerCase() === 'failed') {
    return 'Failed';
  }
  return 'Success';
}

function normalizeStorageInfo(raw: unknown): DatabaseBackupSettingsDto['storageInfo'] {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const o = raw as Record<string, unknown>;
  return {
    totalBytes: readNumber(o, 'totalBytes', 'TotalBytes'),
    usedBytes: readNumber(o, 'usedBytes', 'UsedBytes'),
    freeBytes: readNumber(o, 'freeBytes', 'FreeBytes'),
    usedPercent: readNumber(o, 'usedPercent', 'UsedPercent'),
  };
}

export function normalizeDatabaseBackupSettings(raw: unknown): DatabaseBackupSettingsDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: readNullableString(o, 'publicId', 'PublicId'),
    deploymentMode: mapDeploymentMode(o),
    storagePath: readString(o, 'storagePath', 'StoragePath'),
    maxStoredFiles: readNumber(o, 'maxStoredFiles', 'MaxStoredFiles') || 14,
    autoDeleteEnabled: readBool(o, 'autoDeleteEnabled', 'AutoDeleteEnabled'),
    autoDeleteAfterDays: readNumber(o, 'autoDeleteAfterDays', 'AutoDeleteAfterDays') || 30,
    scheduleFrequency: mapScheduleFrequency(o),
    scheduleTime: readString(o, 'scheduleTime', 'ScheduleTime') || '02:00',
    scheduleDays: readNullableString(o, 'scheduleDays', 'ScheduleDays'),
    compressionLevel: mapCompressionLevel(o),
    encryptionEnabled: readBool(o, 'encryptionEnabled', 'EncryptionEnabled'),
    encryptionAlgorithm: readString(o, 'encryptionAlgorithm', 'EncryptionAlgorithm') || 'AES256',
    hasEncryptionKey: readBool(o, 'hasEncryptionKey', 'HasEncryptionKey'),
    storageInfo: normalizeStorageInfo(o['storageInfo'] ?? o['StorageInfo']),
  };
}

export function normalizeDatabaseBackupLog(raw: unknown): DatabaseBackupLogDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: readString(o, 'publicId', 'PublicId'),
    startedAt: readString(o, 'startedAt', 'StartedAt'),
    completedAt: readNullableString(o, 'completedAt', 'CompletedAt'),
    operationType: mapOperationType(o),
    status: mapStatus(o),
    fileName: readNullableString(o, 'fileName', 'FileName'),
    sizeBytes: readNumber(o, 'sizeBytes', 'SizeBytes') || null,
    errorMessage: readNullableString(o, 'errorMessage', 'ErrorMessage'),
    canDownload: readBool(o, 'canDownload', 'CanDownload'),
  };
}

function toUpsertBody(payload: DatabaseBackupSettingsPayload): Record<string, unknown> {
  return {
    DeploymentMode: payload.deploymentMode,
    StoragePath: payload.storagePath,
    MaxStoredFiles: payload.maxStoredFiles,
    AutoDeleteEnabled: payload.autoDeleteEnabled,
    AutoDeleteAfterDays: payload.autoDeleteAfterDays,
    ScheduleFrequency: payload.scheduleFrequency,
    ScheduleTime: payload.scheduleTime,
    ScheduleDays: payload.scheduleDays,
    CompressionLevel: payload.compressionLevel,
    EncryptionEnabled: payload.encryptionEnabled,
    EncryptionAlgorithm: payload.encryptionAlgorithm,
    EncryptionKey: payload.encryptionKey,
  };
}

@Injectable({ providedIn: 'root' })
export class DatabaseBackupService {
  private readonly http = inject(HttpClient);
  private readonly base = 'database-backup';

  getSettings(): Observable<DatabaseBackupSettingsDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/settings`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeDatabaseBackupSettings(raw)),
    );
  }

  saveSettings(payload: DatabaseBackupSettingsPayload): Observable<DatabaseBackupSettingsDto> {
    return this.http.put<ApiResponse<unknown>>(`${this.base}/settings`, toUpsertBody(payload)).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeDatabaseBackupSettings(raw)),
    );
  }

  runBackup(): Observable<DatabaseBackupRunResult> {
    return this.http.post<ApiResponse<unknown>>(`${this.base}/run`, {}).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        return {
          logPublicId: readString(o, 'logPublicId', 'LogPublicId'),
          status: mapStatus(o),
          errorMessage: readNullableString(o, 'errorMessage', 'ErrorMessage'),
        };
      }),
    );
  }

  listLogs(take = 5): Observable<DatabaseBackupLogDto[]> {
    const params = new HttpParams().set('take', String(take));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/logs`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const list = Array.isArray(raw) ? raw : [];
        return list.map((item) => normalizeDatabaseBackupLog(item));
      }),
    );
  }

  pickFolder(initialPath?: string | null): Observable<DatabaseBackupPickFolderResult> {
    return this.http
      .post<unknown>(`${this.base}/pick-folder`, { InitialPath: initialPath ?? null })
      .pipe(
        map((raw) => {
          const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
          const data = (o['data'] ?? o['Data'] ?? raw) as Record<string, unknown>;
          const source = data && typeof data === 'object' ? data : o;
          return {
            isSupported: readBool(source, 'isSupported', 'IsSupported'),
            cancelled: readBool(source, 'cancelled', 'Cancelled'),
            path: readNullableString(source, 'path', 'Path'),
          };
        }),
      );
  }

  browse(path?: string | null): Observable<DatabaseBackupBrowseResult> {
    let params = new HttpParams();
    if (path === '__roots__') {
      params = params.set('path', '__roots__');
    } else if (path?.trim()) {
      params = params.set('path', path.trim());
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/browse`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const directoriesRaw = o['directories'] ?? o['Directories'];
        return {
          currentPath: readString(o, 'currentPath', 'CurrentPath'),
          parentPath: readNullableString(o, 'parentPath', 'ParentPath'),
          isDriveRoot: readBool(o, 'isDriveRoot', 'IsDriveRoot'),
          directories: Array.isArray(directoriesRaw)
            ? directoriesRaw.map((item) => String(item))
            : [],
        };
      }),
    );
  }

  download(publicId: string, fileName: string): Observable<Blob> {
    return this.http
      .get(`${this.base}/logs/${encodeURIComponent(publicId)}/download`, {
        responseType: 'blob',
      })
      .pipe(
        tap((blob) => {
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = fileName;
          anchor.click();
          URL.revokeObjectURL(url);
        }),
      );
  }
}
