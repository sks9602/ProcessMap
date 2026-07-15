import type { ProcessRole } from '../types/processMap';

export interface RoleLayoutItem {
  role: ProcessRole;
  y: number;
  totalHeight: number;
  level: number;
  hasChildren: boolean;
}

/** Calculates the rendered height of one role subtree from its leaf roles. */
export function getRoleTreeHeight(role: ProcessRole, roles: readonly ProcessRole[]): number {
  const children = roles.filter((item) => item.parentId === role.id);
  return children.length ? children.reduce((sum, child) => sum + getRoleTreeHeight(child, roles), 0) : role.height;
}

/** Builds the prototype column layout where children appear to the right of parents. */
export function getRoleLayout(roles: readonly ProcessRole[], startY: number): RoleLayoutItem[] {
  const result: RoleLayoutItem[] = [];

  /** Traverses one hierarchy level while preserving the collection's sibling order. */
  function traverse(parentId: string | undefined, level: number, levelStartY: number): void {
    const siblings = roles.filter((role) => (role.parentId ?? undefined) === parentId);
    let y = levelStartY;
    for (const role of siblings) {
      const hasChildren = roles.some((item) => item.parentId === role.id);
      const totalHeight = getRoleTreeHeight(role, roles);
      result.push({ role, y, totalHeight, level, hasChildren });
      traverse(role.id, level + 1, y);
      y += totalHeight;
    }
  }

  traverse(undefined, 0, startY);
  return result;
}
