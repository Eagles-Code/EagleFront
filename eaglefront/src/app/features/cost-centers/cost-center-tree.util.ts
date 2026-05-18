import type { CostCenterListItemDto } from '../../core/models/cost-center.model';
import type { CostCenterLookupDto } from '../../core/models/cost-center.model';

export interface CostCenterTreeNode {
  item: CostCenterListItemDto;
  children: CostCenterTreeNode[];
  depth: number;
}

export function costCenterDisplayName(
  item: Pick<CostCenterListItemDto | CostCenterLookupDto, 'nameAr' | 'nameEn'>,
  lang: string,
): string {
  const ar = item.nameAr?.trim();
  const en = item.nameEn?.trim();
  if (lang === 'ar') {
    return ar || en || '';
  }
  return en || ar || '';
}

export function costCenterLookupLabel(
  item: CostCenterLookupDto,
  lang: string,
): string {
  const name = costCenterDisplayName(item, lang);
  return item.code ? `${item.code} — ${name}` : name;
}

function compareByCode(a: CostCenterListItemDto, b: CostCenterListItemDto): number {
  return a.code.localeCompare(b.code, undefined, { numeric: true });
}

export function buildCostCenterTree(items: CostCenterListItemDto[]): CostCenterTreeNode[] {
  const byId = new Map<string, CostCenterListItemDto>();
  for (const item of items) {
    byId.set(item.publicId, item);
  }

  const childrenMap = new Map<string | null, CostCenterListItemDto[]>();
  for (const item of items) {
    const parentId = item.parentCostCenterPublicId;
    const key =
      parentId && byId.has(parentId) ? parentId : null;
    const list = childrenMap.get(key) ?? [];
    list.push(item);
    childrenMap.set(key, list);
  }

  function buildNodes(parentKey: string | null, depth: number): CostCenterTreeNode[] {
    const siblings = (childrenMap.get(parentKey) ?? []).slice().sort(compareByCode);
    return siblings.map((item) => ({
      item,
      depth,
      children: buildNodes(item.publicId, depth + 1),
    }));
  }

  return buildNodes(null, 0);
}

export function flattenTree(nodes: CostCenterTreeNode[]): CostCenterTreeNode[] {
  const out: CostCenterTreeNode[] = [];
  function walk(list: CostCenterTreeNode[]): void {
    for (const n of list) {
      out.push(n);
      walk(n.children);
    }
  }
  walk(nodes);
  return out;
}

export function filterTree(
  nodes: CostCenterTreeNode[],
  term: string,
  lang: string,
): CostCenterTreeNode[] {
  const q = term.trim().toLowerCase();
  if (!q) {
    return nodes;
  }

  function matches(node: CostCenterTreeNode): boolean {
    const name = costCenterDisplayName(node.item, lang).toLowerCase();
    return node.item.code.toLowerCase().includes(q) || name.includes(q);
  }

  function filterList(list: CostCenterTreeNode[]): CostCenterTreeNode[] {
    const result: CostCenterTreeNode[] = [];
    for (const node of list) {
      const filteredChildren = filterList(node.children);
      if (matches(node) || filteredChildren.length > 0) {
        result.push({ ...node, children: filteredChildren });
      }
    }
    return result;
  }

  return filterList(nodes);
}

export function collectDescendantIds(publicId: string, items: CostCenterListItemDto[]): Set<string> {
  const blocked = new Set<string>([publicId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of items) {
      if (
        item.parentCostCenterPublicId &&
        blocked.has(item.parentCostCenterPublicId) &&
        !blocked.has(item.publicId)
      ) {
        blocked.add(item.publicId);
        changed = true;
      }
    }
  }
  return blocked;
}
