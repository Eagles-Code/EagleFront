import type { AppTableLazyEvent } from '../components/data/app-table/app-table.types';

/** Maps AppTable lazy event to 1-based page query fields used by Eagle listPaged APIs. */
export function appTableLazyToPageQuery(event: AppTableLazyEvent): {
  pageNumber: number;
  pageSize: number;
  search: string;
  sortBy: string | null;
  descending: boolean;
} {
  const pageSize = Math.max(event.rows || 10, 1);
  return {
    pageNumber: Math.floor(Math.max(event.first, 0) / pageSize) + 1,
    pageSize,
    search: (event.globalFilter ?? '').trim(),
    sortBy: event.sortField?.trim() || null,
    descending: event.sortOrder === -1,
  };
}
