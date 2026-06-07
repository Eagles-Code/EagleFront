import type { AccountChartRowDto, AccountLookupDto, AccountType } from '../../core/models/account.model';

export interface AccountTreeNode {
  item: AccountChartRowDto;
  children: AccountTreeNode[];
  depth: number;
}

export function accountDisplayName(
  item: Pick<AccountChartRowDto | AccountLookupDto, 'nameAr' | 'nameEn'>,
  lang: string,
): string {
  const ar = item.nameAr?.trim();
  const en = item.nameEn?.trim();
  if (lang === 'ar') {
    return ar || en || '';
  }
  return en || ar || '';
}

export function accountLookupLabel(item: AccountLookupDto, lang: string): string {
  const name = accountDisplayName(item, lang);
  return item.code ? `${item.code} — ${name}` : name;
}

function compareByCode(a: AccountChartRowDto, b: AccountChartRowDto): number {
  return a.code.localeCompare(b.code, undefined, { numeric: true });
}

export function buildAccountTree(items: AccountChartRowDto[]): AccountTreeNode[] {
  const byId = new Map<string, AccountChartRowDto>();
  for (const item of items) {
    byId.set(item.publicId, item);
  }

  const childrenMap = new Map<string | null, AccountChartRowDto[]>();
  for (const item of items) {
    const parentId = item.parentAccountPublicId;
    const key = parentId && byId.has(parentId) ? parentId : null;
    const list = childrenMap.get(key) ?? [];
    list.push(item);
    childrenMap.set(key, list);
  }

  function buildNodes(parentKey: string | null, depth: number): AccountTreeNode[] {
    const siblings = (childrenMap.get(parentKey) ?? []).slice().sort(compareByCode);
    return siblings.map((item) => ({
      item,
      depth,
      children: buildNodes(item.publicId, depth + 1),
    }));
  }

  return buildNodes(null, 0);
}

export interface ParentAccountOption {
  publicId: string;
  code: string;
  name: string;
  depth: number;
  label: string;
}

/** Flat list of group (parent) accounts for statement filters, tree order with indent. */
export function buildParentAccountOptions(chart: AccountChartRowDto[], lang: string): ParentAccountOption[] {
  const roots = buildAccountTree(chart);
  const out: ParentAccountOption[] = [];

  const walk = (nodes: AccountTreeNode[]): void => {
    for (const node of nodes) {
      const isGroup = !node.item.isLeaf || node.children.length > 0;
      if (isGroup) {
        const name = accountDisplayName(node.item, lang);
        const indent = node.depth > 0 ? '\u2003'.repeat(node.depth) : '';
        out.push({
          publicId: node.item.publicId,
          code: node.item.code,
          name,
          depth: node.depth,
          label: `${indent}${node.item.code} — ${name}`,
        });
      }
      if (node.children.length) {
        walk(node.children);
      }
    }
  };

  walk(roots);
  return out;
}

export function filterAccountTree(
  nodes: AccountTreeNode[],
  term: string,
  lang: string,
): AccountTreeNode[] {
  const q = term.trim().toLowerCase();
  if (!q) {
    return nodes;
  }

  function matches(node: AccountTreeNode): boolean {
    const name = accountDisplayName(node.item, lang).toLowerCase();
    return node.item.code.toLowerCase().includes(q) || name.includes(q);
  }

  function filterList(list: AccountTreeNode[]): AccountTreeNode[] {
    const result: AccountTreeNode[] = [];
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

export function collectAccountDescendantIds(
  publicId: string,
  items: AccountChartRowDto[],
): Set<string> {
  const blocked = new Set<string>([publicId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of items) {
      if (
        item.parentAccountPublicId &&
        blocked.has(item.parentAccountPublicId) &&
        !blocked.has(item.publicId)
      ) {
        blocked.add(item.publicId);
        changed = true;
      }
    }
  }
  return blocked;
}

export function accountHasChildren(publicId: string, items: AccountChartRowDto[]): boolean {
  return items.some((i) => i.parentAccountPublicId === publicId);
}

export function findAccountByPublicId(
  publicId: string,
  items: AccountChartRowDto[],
): AccountChartRowDto | undefined {
  return items.find((i) => i.publicId === publicId);
}

export function accountTypeLabelKey(accountType: AccountType): string {
  return `accountForm.accountType.${accountType}`;
}

export function accountNatureLabelKey(nature: number): string {
  return nature === 2 ? 'accountForm.nature.credit' : 'accountForm.nature.debit';
}
