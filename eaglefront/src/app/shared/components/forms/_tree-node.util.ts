import type { TreeNode } from 'primeng/api';
import type { AppTreeNode } from '../_base/models';

export function isAppTreeNode(node: AppTreeNode | TreeNode): node is AppTreeNode {
  return typeof node === 'object' && node !== null && 'key' in node && 'label' in node;
}

export function toPrimeTreeNodes(nodes: Array<AppTreeNode | TreeNode>): TreeNode[] {
  return nodes.map((node) => {
    if (!isAppTreeNode(node)) {
      return node;
    }

    return {
      key: node.key,
      label: node.label,
      data: node.data,
      selectable: node.selectable,
      expanded: node.expanded,
      children: node.children ? toPrimeTreeNodes(node.children) : undefined,
    };
  });
}
