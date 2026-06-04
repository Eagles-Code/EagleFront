/** Keep only digits and a single decimal separator for quantity/price fields. */
export function sanitizeDecimalInput(raw: string, maxFractionDigits = 4): string {
  let s = raw.replace(/[^\d.,]/g, '').replace(/,/g, '.');
  const dot = s.indexOf('.');
  if (dot >= 0) {
    const intPart = s.slice(0, dot).replace(/\./g, '');
    let frac = s.slice(dot + 1).replace(/\./g, '');
    if (maxFractionDigits >= 0) {
      frac = frac.slice(0, maxFractionDigits);
    }
    s = frac.length > 0 || raw.endsWith('.') || raw.endsWith(',') ? `${intPart}.${frac}` : intPart;
  } else {
    s = s.replace(/\./g, '');
  }
  return s;
}

export function parseDecimalInput(value: string): number | null {
  const t = value.trim().replace(/,/g, '');
  if (!t || t === '.') {
    return null;
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
