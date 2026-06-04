/**
 * Split multiple serials from pasted/scanned text.
 * Does NOT split on commas — serial format varies by product (IMEI, S/N, slashes, spaces, etc.).
 */
export function parseSerialNumbersFromText(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }
  if (/[\r\n]/.test(trimmed)) {
    return trimmed
      .split(/[\r\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  if (trimmed.includes(';')) {
    return trimmed
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [trimmed];
}

/** One serial from the input field (full line as-is when not multi-line). */
export function singleSerialFromInput(text: string): string {
  return parseSerialNumbersFromText(text)[0]?.trim() ?? '';
}

export function hasDuplicateSerialNumbers(serials: readonly string[]): boolean {
  const seen = new Set<string>();
  for (const s of serials) {
    const key = s.toLowerCase();
    if (seen.has(key)) {
      return true;
    }
    seen.add(key);
  }
  return false;
}
