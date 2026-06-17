export interface SerialTrackedLine {
  id: string;
  serialNumbers: string[];
}

export function normalizeSerialKey(serial: string): string {
  return serial.trim().toLowerCase();
}

export function isSerialUsedInLines(
  serial: string,
  lines: SerialTrackedLine[],
  excludeLineId?: string,
): boolean {
  const key = normalizeSerialKey(serial);
  if (!key) return false;
  return lines.some(
    (line) =>
      line.id !== excludeLineId &&
      line.serialNumbers.some((value) => normalizeSerialKey(value) === key),
  );
}

export function hasDuplicateSerialsInLines(lines: SerialTrackedLine[]): boolean {
  const seen = new Set<string>();
  for (const line of lines) {
    for (const serial of line.serialNumbers) {
      const key = normalizeSerialKey(serial);
      if (!key) continue;
      if (seen.has(key)) return true;
      seen.add(key);
    }
  }
  return false;
}

export function assertSerialsNotUsed(
  serials: string[],
  lines: SerialTrackedLine[],
  excludeLineId?: string,
): boolean {
  for (const serial of serials) {
    if (isSerialUsedInLines(serial, lines, excludeLineId)) {
      return false;
    }
  }
  return true;
}
