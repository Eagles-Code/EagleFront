import { describe, expect, it } from 'vitest';
import { isValidPhoneForCountry, normalizePhoneInput, phoneExampleForCountry } from './phone-format.util';

describe('phone-format.util', () => {
  it('normalizes phone input', () => {
    expect(normalizePhoneInput('+966 50 123 4567')).toBe('+966501234567');
    expect(normalizePhoneInput('050-123-4567')).toBe('0501234567');
  });

  it('validates by country', () => {
    expect(isValidPhoneForCountry('0501234567', 'SA')).toBe(true);
    expect(isValidPhoneForCountry('123', 'SA')).toBe(false);
  });

  it('returns example for country', () => {
    expect(phoneExampleForCountry('SA')).toContain('050');
  });
});
