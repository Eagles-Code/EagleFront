/** Pure validation rules (no Angular dependency) — used by validators and unit tests. */

export function isArabicPersonName(value: string): boolean {
  return /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s]+$/.test(value);
}

export function isEnglishPersonName(value: string): boolean {
  return /^[A-Za-z\s]+$/.test(value);
}

export function isValidUsername(value: string): boolean {
  return /^[A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF._@-]*$/.test(value);
}

export function isValidEntityName(value: string): boolean {
  const trimmed = value.trimStart();
  return /^[\u0600-\u06FFA-Za-z][\u0600-\u06FF\u0750-\u077F\u08A0-\u08FFA-Za-z0-9\s\-_().]*$/.test(trimmed);
}

/** Clamp date-range filter: if to < from, clear to. */
export function clampDateRangeTo(from: string, to: string): { from: string; to: string } {
  if (from && to && to < from) {
    return { from, to: '' };
  }
  return { from, to };
}
