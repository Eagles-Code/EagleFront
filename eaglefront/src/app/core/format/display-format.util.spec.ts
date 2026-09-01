import { describe, expect, it } from 'vitest';
import {
  formatIsoDate,
  parseDateInputToIso,
  decimalStep,
  formatDecimalValue,
  normalizeDateFormatKey,
} from './display-format.util';

describe('display-format.util', () => {
  it('formats ISO dates per setting', () => {
    expect(formatIsoDate('2025-03-15', 'yyyy-MM-dd')).toBe('2025-03-15');
    expect(formatIsoDate('2025-03-15', 'dd/MM/yyyy')).toBe('15/03/2025');
    expect(formatIsoDate('2025-03-15', 'MM/dd/yyyy')).toBe('03/15/2025');
  });

  it('parses display input back to ISO', () => {
    expect(parseDateInputToIso('15/03/2025', 'dd/MM/yyyy')).toBe('2025-03-15');
    expect(parseDateInputToIso('03/15/2025', 'MM/dd/yyyy')).toBe('2025-03-15');
    expect(parseDateInputToIso('2025-03-15', 'yyyy-MM-dd')).toBe('2025-03-15');
  });

  it('normalizes date format keys', () => {
    expect(normalizeDateFormatKey('dd/MM/yyyy')).toBe('dd/MM/yyyy');
    expect(normalizeDateFormatKey('invalid')).toBe('yyyy-MM-dd');
  });

  it('builds decimal step from places', () => {
    expect(decimalStep(0)).toBe('1');
    expect(decimalStep(2)).toBe('0.01');
  });

  it('formats decimal values', () => {
    expect(formatDecimalValue(12.5, 2, 'en')).toBe('12.50');
  });
});
