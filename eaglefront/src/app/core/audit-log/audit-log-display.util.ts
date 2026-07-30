import {
  DEFAULT_TIME_ZONE_ID,
  parseApiUtcDateTime,
} from '../i18n/format-utc-local.util';
import type { LocaleId } from '../i18n/locale.util';
import type { AuditLogRowDto } from './audit-log.model';

export function auditLogModuleLabelKey(moduleKey: string): string {
  const key = moduleKey?.trim() || 'core';
  return `shell.nav.sections.${key}`;
}

export function formatAuditLogDate(value: string, _lang: LocaleId = 'ar'): string {
  const date = parseApiUtcDateTime(value);
  if (!date) {
    return '—';
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DEFAULT_TIME_ZONE_ID,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);

  const day = parts.find((p) => p.type === 'day')?.value ?? '00';
  const month = parts.find((p) => p.type === 'month')?.value ?? '00';
  const year = parts.find((p) => p.type === 'year')?.value ?? '0000';
  return `${day}/${month}/${year}`;
}

export function formatAuditLogTime(value: string, _lang: LocaleId = 'ar'): string {
  const date = parseApiUtcDateTime(value);
  if (!date) {
    return '—';
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DEFAULT_TIME_ZONE_ID,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const second = parts.find((p) => p.type === 'second')?.value ?? '00';
  return `${hour}:${minute}:${second}`;
}

export function downloadAuditLogBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function buildAuditLogExportFileName(): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `audit-log-${stamp}.xlsx`;
}

export type AuditLogDisplayRow = AuditLogRowDto;
