import { describe, expect, it } from 'vitest';
import { mapTabularReportToDocument } from './tabular-report.mapper';

describe('mapTabularReportToDocument', () => {
  it('sets rtl direction for Arabic locale', () => {
    const doc = mapTabularReportToDocument({
      title: 'Test',
      columns: [{ key: 'a', header: 'A' }],
      rows: [{ cells: ['1'] }],
      locale: 'ar',
    });
    expect(doc.direction).toBe('rtl');
    expect(doc.locale).toBe('ar');
  });

  it('sets ltr direction for English locale', () => {
    const doc = mapTabularReportToDocument({
      title: 'Test',
      columns: [{ key: 'a', header: 'A' }],
      rows: [{ cells: ['1'] }],
      locale: 'en',
    });
    expect(doc.direction).toBe('ltr');
  });
});
