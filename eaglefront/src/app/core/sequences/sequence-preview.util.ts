import { SequenceResetPolicy, type SequenceResetPolicyValue } from '../models/sequence.model';

export interface SequencePreviewInput {
  code: string;
  currentValue: number;
  paddingLength: number;
  resetPolicy: SequenceResetPolicyValue;
  year?: number | null;
  month?: number | null;
}

function padValue(value: number, paddingLength: number): string {
  const len = Math.max(0, Math.min(32, Math.floor(paddingLength) || 0));
  if (len === 0) {
    return String(Math.max(0, Math.floor(value)));
  }
  return String(Math.max(0, Math.floor(value))).padStart(len, '0');
}

function resolveYearMonth(input: SequencePreviewInput): { year: number; month: number } {
  const now = new Date();
  const year = input.year ?? now.getFullYear();
  const month = input.month ?? now.getMonth() + 1;
  return { year, month };
}

/** Client-side format preview only — does not call the server generator. */
export function buildSequencePreview(input: SequencePreviewInput): string {
  const code = (input.code ?? '').trim();
  const padded = padValue(input.currentValue ?? 0, input.paddingLength ?? 6);
  const { year, month } = resolveYearMonth(input);

  switch (input.resetPolicy) {
    case SequenceResetPolicy.Yearly:
      return code ? `${code}-${year}/${padded}` : `${year}/${padded}`;
    case SequenceResetPolicy.Monthly: {
      const mm = String(month).padStart(2, '0');
      return code ? `${code}-${year}/${mm}/${padded}` : `${year}/${mm}/${padded}`;
    }
    default:
      return code ? `${code}-${padded}` : padded;
  }
}

export function formatPaddingHint(paddingLength: number): string {
  const len = Math.max(0, Math.min(32, Math.floor(paddingLength) || 0));
  if (len === 0) {
    return '0';
  }
  return '0'.repeat(len);
}
