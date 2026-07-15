import { describe, expect, it } from 'vitest';
import { NodeType } from '../types';
import { getFacingConnectionAnchors, getLinkPathInfo, getNearestPerimeterPoint, getSmartElbowPath, isPointInRect, isPointOnRectBorder } from './geometry';
import { LinkType } from '../types';

describe('geometry boundary helpers', () => {
  it('includes rectangle boundaries in hit testing', () => {
    const rectangle = { X: 10, Y: 20, WIDTH: 100, HEIGHT: 50 };

    expect(isPointInRect(10, 20, rectangle)).toBe(true);
    expect(isPointInRect(111, 20, rectangle)).toBe(false);
    expect(isPointOnRectBorder(110, 45, rectangle)).toBe(true);
  });

  it('selects a decision-node anchor nearest to the target', () => {
    const node = { X: 100, Y: 100, WIDTH: 80, HEIGHT: 60, TYPE: NodeType.DECISION };

    expect(getNearestPerimeterPoint(node, 181, 130)).toEqual({ X: 1, Y: 0.5 });
    expect(getNearestPerimeterPoint(node, 140, 99)).toEqual({ X: 0.5, Y: 0 });
  });

  it('slides along rectangular borders and snaps near a side midpoint', () => {
    const node = { X: 100, Y: 100, WIDTH: 80, HEIGHT: 60 };

    expect(getNearestPerimeterPoint(node, 181, 118)).toEqual({ X: 1, Y: 0.3 });
    expect(getNearestPerimeterPoint(node, 181, 131)).toEqual({ X: 1, Y: 0.5 });
  });

  it('connects two nodes from and to the midpoint of the facing borders', () => {
    const source = { ID: 'source', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Source', X: 20, Y: 40, WIDTH: 100, HEIGHT: 50 };
    const target = { ID: 'target', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Target', X: 240, Y: 140, WIDTH: 100, HEIGHT: 50 };
    const result = getLinkPathInfo(source, target, { TYPE: LinkType.ELBOW });

    expect(result.points[0]).toEqual({ X: 120, Y: 65 });
    expect(result.points.at(-1)).toEqual({ X: 240, Y: 165 });
  });

  it('selects vertical facing borders when vertical distance is dominant', () => {
    const source = { ID: 'source', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Source', X: 100, Y: 300, WIDTH: 100, HEIGHT: 50 };
    const target = { ID: 'target', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Target', X: 120, Y: 40, WIDTH: 100, HEIGHT: 50 };

    expect(getFacingConnectionAnchors(source, target)).toEqual({
      source: { X: 0.5, Y: 0 },
      target: { X: 0.5, Y: 1 },
    });
  });

  it('keeps elbow segments orthogonal for a bottom-to-top route in the lower-right quadrant', () => {
    const result = getSmartElbowPath({ X: 100, Y: 100 }, { X: 220, Y: 220 }, 'bottom', 'top');

    result.points.slice(1).forEach((point, index) => {
      const previous = result.points[index];
      expect(point.X === previous.X || point.Y === previous.Y).toBe(true);
    });
  });

  it('uses one direct Z bend line for a bottom-to-top route in the lower-left quadrant', () => {
    const result = getSmartElbowPath({ X: 240, Y: 90 }, { X: 100, Y: 160 }, 'bottom', 'top');

    expect(result.points).toEqual([
      { X: 240, Y: 90 },
      { X: 240, Y: 125 },
      { X: 100, Y: 125 },
      { X: 100, Y: 160 },
    ]);
    expect(result.segmentHandles).toHaveLength(1);
  });
});
