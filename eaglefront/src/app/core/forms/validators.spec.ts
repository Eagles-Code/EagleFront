import { describe, expect, it } from 'vitest';
import {
  isArabicPersonName,
  isEnglishPersonName,
  isValidEntityName,
  isValidUsername,
  clampDateRangeTo,
} from './validation-rules';
import { isValidPhoneForCountry } from '../phone/phone-format.util';

describe('validation-rules', () => {
  it('validates Arabic person names', () => {
    expect(isArabicPersonName('محمد')).toBe(true);
    expect(isArabicPersonName('محمد123')).toBe(false);
  });

  it('validates English person names', () => {
    expect(isEnglishPersonName('John Doe')).toBe(true);
    expect(isEnglishPersonName('John1')).toBe(false);
  });

  it('validates usernames', () => {
    expect(isValidUsername('user_1')).toBe(true);
    expect(isValidUsername('1user')).toBe(false);
  });

  it('validates entity names', () => {
    expect(isValidEntityName('Product 123')).toBe(true);
    expect(isValidEntityName('123Product')).toBe(false);
  });

  it('clamps invalid filter range', () => {
    expect(clampDateRangeTo('2025-06-01', '2025-05-01')).toEqual({
      from: '2025-06-01',
      to: '',
    });
  });
});

describe('phone-format.util', () => {
  it('validates Saudi numbers', () => {
    expect(isValidPhoneForCountry('0501234567', 'SA')).toBe(true);
    expect(isValidPhoneForCountry('123', 'SA')).toBe(false);
  });
});
