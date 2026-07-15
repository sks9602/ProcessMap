import { describe, expect, it } from 'vitest';
import type { ProcessNode } from '../types/processMap';
import { createEditableEdgePath, createEdgePath, getNearestPerimeterAnchor, getNodeAnchor, getNodeCenter } from './geometry';

const SOURCE_NODE: ProcessNode = {
  id: 'SOURCE',
  type: 'UNIT_PROCESS',
  label: 'Source',
  description: '',
  x: 100,
  y: 100,
  width: 120,
  height: 60,
  fill: '#ffffff',
  stroke: '#000000',
  textColor: '#000000',
};

const TARGET_NODE: ProcessNode = {
  ...SOURCE_NODE,
  id: 'TARGET',
  x: 400,
  y: 220,
};

/**
 * Verifies geometry helpers against stable diagram-coordinate examples.
 */
describe('geometry', function geometrySuite() {
  /**
   * Confirms that a node center derives from position and size.
   */
  it('calculates a node center', function calculatesNodeCenter() {
    expect(getNodeCenter(SOURCE_NODE)).toEqual({ x: 160, y: 130 });
  });

  /**
   * Confirms that a horizontal target anchors the source on its right border.
   */
  it('anchors toward the target border', function anchorsTowardTarget() {
    const anchor = getNodeAnchor(SOURCE_NODE, TARGET_NODE);
    expect(anchor.x).toBe(SOURCE_NODE.x + SOURCE_NODE.width);
    expect(anchor.y).toBeGreaterThan(SOURCE_NODE.y);
    expect(anchor.y).toBeLessThan(SOURCE_NODE.y + SOURCE_NODE.height);
  });

  /**
   * Confirms that generated connectors use an orthogonal elbow path.
   */
  it('creates an elbow path', function createsElbowPath() {
    expect(createEdgePath(SOURCE_NODE, TARGET_NODE)).toMatch(/^M .+ L .+ L .+ L .+$/);
  });

  /** Confirms that dragged anchors remain constrained to a node border. */
  it('projects connection anchors onto the nearest border', function projectsAnchorToBorder() {
    expect(getNearestPerimeterAnchor(SOURCE_NODE, { x: 105, y: 132 })).toEqual({ x: 0, y: expect.any(Number) });
  });

  /** Confirms that manually moved elbow control points are used by the path. */
  it('creates an editable elbow path from control points', function createsEditablePath() {
    const path = createEditableEdgePath(SOURCE_NODE, TARGET_NODE, {
      id: 'EDGE', sourceId: 'SOURCE', targetId: 'TARGET', label: '', linkType: 'ELBOW', lineStyle: 'SOLID',
      startMarker: 'NONE', endMarker: 'ARROW', color: '#000000', controlPoints: [{ x: 280, y: 130 }, { x: 280, y: 250 }],
    });
    expect(path).toContain('L 280 130 L 280 250');
  });
});
