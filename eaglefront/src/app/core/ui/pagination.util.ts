export type PaginationItem =
  | { kind: 'page'; page: number }
  | { kind: 'ellipsis'; id: 'start' | 'end' };

/**
 * Builds a compact pagination sequence with first/last pages and ellipses.
 * @param currentPage 1-based active page
 * @param totalPages total page count
 * @param siblingCount pages shown on each side of the current page
 */
export function buildPaginationItems(
  currentPage: number,
  totalPages: number,
  siblingCount = 1,
): PaginationItem[] {
  if (totalPages <= 0) {
    return [];
  }

  const maxVisible = siblingCount * 2 + 5;
  if (totalPages <= maxVisible) {
    return Array.from({ length: totalPages }, (_, index) => ({
      kind: 'page' as const,
      page: index + 1,
    }));
  }

  const items: PaginationItem[] = [];
  const leftSibling = Math.max(currentPage - siblingCount, 2);
  const rightSibling = Math.min(currentPage + siblingCount, totalPages - 1);
  const showStartEllipsis = leftSibling > 2;
  const showEndEllipsis = rightSibling < totalPages - 1;

  items.push({ kind: 'page', page: 1 });

  if (showStartEllipsis) {
    items.push({ kind: 'ellipsis', id: 'start' });
  } else {
    for (let page = 2; page < leftSibling; page += 1) {
      items.push({ kind: 'page', page });
    }
  }

  for (let page = leftSibling; page <= rightSibling; page += 1) {
    items.push({ kind: 'page', page });
  }

  if (showEndEllipsis) {
    items.push({ kind: 'ellipsis', id: 'end' });
  } else {
    for (let page = rightSibling + 1; page < totalPages; page += 1) {
      items.push({ kind: 'page', page });
    }
  }

  items.push({ kind: 'page', page: totalPages });
  return items;
}
