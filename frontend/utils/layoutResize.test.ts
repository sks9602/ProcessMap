import { describe, expect, it } from 'vitest';
import type { Role } from '../types';
import {
  distributeSegmentsEvenly,
  fitBoundedSegments,
  getLeafRolesInDisplayOrder,
  getRoleHeaderWidth,
  resizeBoundedSegments,
  segmentsFillAvailableSize,
} from './layoutResize';

describe('bounded role and phase resizing', () => {
  it('evenly divides the full paper dimension for automatic segment sizing', () => {
    const result = distributeSegmentsEvenly([
      { id: 'first', size: 150, minimum: 50 },
      { id: 'second', size: 150, minimum: 50 },
      { id: 'third', size: 150, minimum: 50 },
    ], 750);

    expect(Object.fromEntries(result)).toEqual({ first: 250, second: 250, third: 250 });
    expect(segmentsFillAvailableSize([
      { id: 'first', size: 250, minimum: 50 },
      { id: 'second', size: 250, minimum: 50 },
      { id: 'third', size: 250, minimum: 50 },
    ], 750)).toBe(true);
  });

  it('moves an internal boundary by inversely resizing the following segment', () => {
    const result = resizeBoundedSegments([
      { id: 'first', size: 200, minimum: 50 },
      { id: 'second', size: 200, minimum: 50 },
      { id: 'third', size: 200, minimum: 50 },
    ], 'first', 300, 600);

    expect(Object.fromEntries(result)).toEqual({ first: 300, second: 100, third: 200 });
  });

  it('clamps the final segment to the remaining paper size', () => {
    const result = resizeBoundedSegments([
      { id: 'first', size: 200, minimum: 50 },
      { id: 'last', size: 200, minimum: 50 },
    ], 'last', 500, 500);

    expect(result.get('first')).toBe(200);
    expect(result.get('last')).toBe(300);
  });

  it('shrinks overflowing segments without violating their minimum sizes', () => {
    const result = fitBoundedSegments([
      { id: 'first', size: 300, minimum: 50 },
      { id: 'second', size: 300, minimum: 50 },
    ], 400);

    expect([...result.values()].reduce((sum, size) => sum + size, 0)).toBe(400);
    expect(result.get('second')).toBe(100);
  });

  it('uses the rendered leaf order and nesting depth for layout limits', () => {
    const roles: Role[] = [
      { ID: 'root', NAME: 'Root', HEIGHT: 200, ORDER: 0 },
      { ID: 'child-2', NAME: 'Child 2', HEIGHT: 100, ORDER: 1, PARENT_ID: 'root' },
      { ID: 'child-1', NAME: 'Child 1', HEIGHT: 100, ORDER: 0, PARENT_ID: 'root' },
      { ID: 'other', NAME: 'Other', HEIGHT: 200, ORDER: 1 },
    ];

    expect(getLeafRolesInDisplayOrder(roles).map(role => role.ID)).toEqual(['child-1', 'child-2', 'other']);
    expect(getRoleHeaderWidth(roles)).toBe(60);
  });
});
