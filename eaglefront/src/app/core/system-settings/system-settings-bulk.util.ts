import { forkJoin, map, Observable } from 'rxjs';
import type { SystemSettingLookupItem, SystemSettingsService } from './system-settings.service';

export type SettingsValueMap = Map<string, string | null>;

export function buildSettingsValueMap(
  items: SystemSettingLookupItem[],
  keys: readonly string[],
): SettingsValueMap {
  const map = new Map<string, string | null>();
  for (const key of keys) {
    const row = items.find((i) => i.key === key);
    map.set(key, row?.value ?? null);
  }
  return map;
}

export function loadSettingsByKeys(
  service: SystemSettingsService,
  keys: readonly string[],
): Observable<SettingsValueMap> {
  return service.lookup().pipe(map((items) => buildSettingsValueMap(items, keys)));
}

export function parseSettingBool(value: string | null | undefined, fallback = false): boolean {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  return value.toLowerCase() !== 'false';
}

export function parseSettingInt(value: string | null | undefined, fallback: number): number {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function parseSettingString(value: string | null | undefined, fallback = ''): string {
  if (value === null || value === undefined) {
    return fallback;
  }
  return value;
}

export function saveChangedSettings(
  service: SystemSettingsService,
  initial: SettingsValueMap,
  current: Record<string, string | null>,
): Observable<void> {
  const updates: { key: string; value: string | null }[] = [];
  for (const [key, value] of Object.entries(current)) {
    const prev = initial.get(key) ?? null;
    const next = value === '' ? null : value;
    if (prev !== next) {
      updates.push({ key, value: next });
    }
  }
  if (updates.length === 0) {
    return new Observable((sub) => {
      sub.next();
      sub.complete();
    });
  }
  return forkJoin(updates.map((u) => service.updateByKey(u.key, u.value))).pipe(map(() => undefined));
}
