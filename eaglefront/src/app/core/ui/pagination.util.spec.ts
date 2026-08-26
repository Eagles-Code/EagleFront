import { describe, expect, it } from 'vitest';
import { buildPaginationItems } from './pagination.util';

function pages(items: ReturnType<typeof buildPaginationItems>): number[] {
  return items.filter((item) => item.kind === 'page').map((item) => item.page);
}

describe('buildPaginationItems', () => {
  it('returns empty array when totalPages is zero', () => {
    expect(buildPaginationItems(1, 0)).toEqual([]);
  });

  it('returns all pages when totalPages is small', () => {
    expect(pages(buildPaginationItems(3, 7))).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('shows start and end pages with ellipses in the middle', () => {
    const items = buildPaginationItems(50, 124);
    expect(items.some((item) => item.kind === 'ellipsis' && item.id === 'start')).toBe(true);
    expect(items.some((item) => item.kind === 'ellipsis' && item.id === 'end')).toBe(true);
    expect(pages(items)).toEqual([1, 49, 50, 51, 124]);
  });

  it('shows pages near the start without a start ellipsis', () => {
    const items = buildPaginationItems(3, 124);
    expect(items.some((item) => item.kind === 'ellipsis' && item.id === 'start')).toBe(false);
    expect(items.some((item) => item.kind === 'ellipsis' && item.id === 'end')).toBe(true);
    expect(pages(items)).toEqual([1, 2, 3, 4, 124]);
  });

  it('shows pages near the end without an end ellipsis', () => {
    const items = buildPaginationItems(122, 124);
    expect(items.some((item) => item.kind === 'ellipsis' && item.id === 'start')).toBe(true);
    expect(items.some((item) => item.kind === 'ellipsis' && item.id === 'end')).toBe(false);
    expect(pages(items)).toEqual([1, 121, 122, 123, 124]);
  });
});
