import { describe, expect, it } from 'vitest';
import type { ProcessRole } from '../types/processMap';
import { getRoleLayout } from './roles';

const ROLES: ProcessRole[] = [
  { id: 'PARENT', name: 'Parent', height: 100, color: '#fff' },
  { id: 'CHILD-1', parentId: 'PARENT', name: 'Child 1', height: 70, color: '#fff' },
  { id: 'CHILD-2', parentId: 'PARENT', name: 'Child 2', height: 80, color: '#fff' },
  { id: 'ROOT-2', name: 'Root 2', height: 90, color: '#fff' },
];

/** Verifies hierarchical role column and row placement. */
describe('role layout', function roleLayoutSuite() {
  /** Confirms children share the parent's Y range and the next root follows its subtree. */
  it('places children to the right within the parent height', function placesHierarchy() {
    const layout = getRoleLayout(ROLES, 40);
    expect(layout.find((item) => item.role.id === 'PARENT')).toMatchObject({ y: 40, totalHeight: 150, level: 0 });
    expect(layout.find((item) => item.role.id === 'CHILD-1')).toMatchObject({ y: 40, level: 1 });
    expect(layout.find((item) => item.role.id === 'CHILD-2')).toMatchObject({ y: 110, level: 1 });
    expect(layout.find((item) => item.role.id === 'ROOT-2')).toMatchObject({ y: 190, level: 0 });
  });
});
