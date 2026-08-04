import { describe, expect, it } from 'vitest';
import { ArrowShape, LineStyle, LinkType, NodeType } from '../types';
import { generatePathWithJumps, getConnectionAnchorCandidates, getFacingConnectionAnchors, getLinkPathInfo, getNearestPerimeterPoint, getSmartElbowPath, isPointInRect, isPointOnRectBorder, snapNodeMoveToStraightLinks } from './geometry';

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
  it('restricts start and end objects to the four cardinal connection points', () => {
    const start = { X: 100, Y: 100, WIDTH: 40, HEIGHT: 40, TYPE: NodeType.START };
    const end = { X: 200, Y: 100, WIDTH: 40, HEIGHT: 40, TYPE: NodeType.END };

    expect(getNearestPerimeterPoint(start, 138, 109)).toEqual({ X: 1, Y: 0.5 });
    expect(getNearestPerimeterPoint(end, 209, 102)).toEqual({ X: 0.5, Y: 0 });
  });

  it('snaps Unit Process side anchors to the Process ID area center and exposes matching guides', () => {
    const node = {
      ID: 'unit', TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: 'Review', PROCESS_ID: 'P-01',
      X: 100, Y: 100, WIDTH: 120, HEIGHT: 60,
    };

    expect(getNearestPerimeterPoint(node, 99, 112)).toEqual({ X: 0, Y: 1 / 6 });
    expect(getConnectionAnchorCandidates(node)).toContainEqual({ X: 0, Y: 1 / 6 });
    expect(getConnectionAnchorCandidates(node)).toContainEqual({ X: 1, Y: 1 / 6 });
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

  it('enforces the requested outward start and inward end direction for every edge combination', () => {
    const directions = {
      top: { X: 0, Y: -1 },
      right: { X: 1, Y: 0 },
      bottom: { X: 0, Y: 1 },
      left: { X: -1, Y: 0 },
    } as const;
    const sides = Object.keys(directions) as Array<keyof typeof directions>;
    const sourceRect = { X: 100, Y: 100, WIDTH: 80, HEIGHT: 60 };
    const targetRect = { X: 260, Y: 220, WIDTH: 80, HEIGHT: 60 };
    const sourceAnchors = {
      top: { X: 140, Y: 100 },
      right: { X: 180, Y: 130 },
      bottom: { X: 140, Y: 160 },
      left: { X: 100, Y: 130 },
    } as const;
    const targetAnchors = {
      top: { X: 300, Y: 220 },
      right: { X: 340, Y: 250 },
      bottom: { X: 300, Y: 280 },
      left: { X: 260, Y: 250 },
    } as const;

    sides.forEach((startSide) => {
      sides.forEach((endSide) => {
        const start = sourceAnchors[startSide];
        const end = targetAnchors[endSide];
        const result = getSmartElbowPath(start, end, startSide, endSide, [], [sourceRect, targetRect]);
        const first = result.points[1];
        const beforeLast = result.points.at(-2)!;
        const sourceDirection = directions[startSide];
        const targetDirection = directions[endSide];
        const firstDelta = { X: first.X - start.X, Y: first.Y - start.Y };
        const finalDelta = { X: end.X - beforeLast.X, Y: end.Y - beforeLast.Y };

        expect(firstDelta.X * sourceDirection.X + firstDelta.Y * sourceDirection.Y).toBeGreaterThan(0);
        expect(finalDelta.X * -targetDirection.X + finalDelta.Y * -targetDirection.Y).toBeGreaterThan(0);
        result.points.slice(1).forEach((point, index) => {
          const previous = result.points[index];
          expect(point.X === previous.X || point.Y === previous.Y).toBe(true);
        });
      });
    });
  });

  it('uses the minimum zero- and one-bend routes when endpoint directions allow them', () => {
    const direct = getSmartElbowPath({ X: 100, Y: 100 }, { X: 260, Y: 100 }, 'right', 'left');
    const oneBend = getSmartElbowPath({ X: 100, Y: 100 }, { X: 260, Y: 220 }, 'right', 'top');

    expect(direct.points).toEqual([{ X: 100, Y: 100 }, { X: 260, Y: 100 }]);
    expect(oneBend.points).toEqual([
      { X: 100, Y: 100 },
      { X: 260, Y: 100 },
      { X: 260, Y: 220 },
    ]);
  });

  it('routes around the connected object interiors while preserving endpoint directions', () => {
    const result = getSmartElbowPath(
      { X: 180, Y: 130 },
      { X: 260, Y: 220 },
      'right',
      'top',
      [],
      [
        { X: 100, Y: 100, WIDTH: 80, HEIGHT: 60 },
        { X: 220, Y: 220, WIDTH: 80, HEIGHT: 60 },
      ],
    );

    expect(result.points[1].X).toBeGreaterThan(180);
    expect(result.points.at(-2)!.Y).toBeLessThan(220);
    expect(result.points.length - 2).toBeLessThanOrEqual(3);
  });
});

describe('Straight Line movement snapping', () => {
  const node = (ID: string, X: number, Y: number) => ({
    ID, TYPE: NodeType.UNIT_PROCESS, PARENT_ID: null, LABEL: ID,
    X, Y, WIDTH: 100, HEIGHT: 40,
  });

  it('moves a nearby endpoint onto an exact horizontal line', () => {
    const nodes = [node('source', 0, 0), node('target', 200, 40)];
    const links = [{
      ID: 'line', SOURCE_ID: 'source', TARGET_ID: 'target', PARENT_ID: null,
      TYPE: LinkType.STRAIGHT, STYLE: LineStyle.SOLID, COLOR: '#000000',
      START_MARKER: ArrowShape.NONE, END_MARKER: ArrowShape.ARROW,
      SOURCE_ANCHOR: { X: 1, Y: 0.5 }, TARGET_ANCHOR: { X: 0, Y: 0.5 },
    }];

    expect(snapNodeMoveToStraightLinks(nodes, links, [{ id: 'target', x: 200, y: 5 }]))
      .toEqual([{ id: 'target', x: 200, y: 0 }]);
  });

  it('moves a nearby endpoint onto an exact vertical line', () => {
    const nodes = [node('source', 100, 0), node('target', 200, 200)];
    const links = [{
      ID: 'line', SOURCE_ID: 'source', TARGET_ID: 'target', PARENT_ID: null,
      TYPE: LinkType.STRAIGHT, STYLE: LineStyle.SOLID, COLOR: '#000000',
      START_MARKER: ArrowShape.NONE, END_MARKER: ArrowShape.ARROW,
      SOURCE_ANCHOR: { X: 0.5, Y: 1 }, TARGET_ANCHOR: { X: 0.5, Y: 0 },
    }];

    expect(snapNodeMoveToStraightLinks(nodes, links, [{ id: 'target', x: 105, y: 200 }]))
      .toEqual([{ id: 'target', x: 100, y: 200 }]);
  });

  it('preserves a moving selection and ignores lines outside the threshold', () => {
    const nodes = [node('source', 0, 0), node('target', 200, 40), node('companion', 300, 80)];
    const links = [{
      ID: 'line', SOURCE_ID: 'source', TARGET_ID: 'target', PARENT_ID: null,
      TYPE: LinkType.STRAIGHT, STYLE: LineStyle.SOLID, COLOR: '#000000',
      START_MARKER: ArrowShape.NONE, END_MARKER: ArrowShape.ARROW,
      SOURCE_ANCHOR: { X: 1, Y: 0.5 }, TARGET_ANCHOR: { X: 0, Y: 0.5 },
    }];

    expect(snapNodeMoveToStraightLinks(nodes, links, [
      { id: 'target', x: 200, y: 5 },
      { id: 'companion', x: 300, y: 45 },
    ])).toEqual([
      { id: 'target', x: 200, y: 0 },
      { id: 'companion', x: 300, y: 40 },
    ]);
    expect(snapNodeMoveToStraightLinks(nodes, links, [{ id: 'target', x: 200, y: 6 }]))
      .toEqual([{ id: 'target', x: 200, y: 6 }]);
  });
});

describe('connection line bridges', () => {
  it('adds a curved bridge to an arbitrary-angle straight segment crossing straight and elbow paths', () => {
    const straightCrossing = generatePathWithJumps(
      [{ X: 0, Y: 0 }, { X: 100, Y: 100 }],
      ['M 0 100 L 100 0'],
    );
    const elbowCrossing = generatePathWithJumps(
      [{ X: 0, Y: 0 }, { X: 100, Y: 100 }],
      ['M 40 0 L 40 60 L 90 60'],
    );

    expect(straightCrossing).toContain(' A 6 6 0 0 1 ');
    expect(elbowCrossing).toContain(' A 6 6 0 0 1 ');
  });

  it('uses one stable overlap bridge for collinear and identical source-target paths', () => {
    const partialOverlap = generatePathWithJumps(
      [{ X: 0, Y: 0 }, { X: 100, Y: 0 }],
      ['M 20 0 L 80 0'],
    );
    const identicalPath = generatePathWithJumps(
      [{ X: 0, Y: 0 }, { X: 100, Y: 0 }],
      ['M 0 0 L 100 0'],
    );

    expect(partialOverlap.match(/ A 6 6 /g)).toHaveLength(1);
    expect(identicalPath.match(/ A 6 6 /g)).toHaveLength(1);
  });

  it('excludes endpoint crossings and deduplicates coincident or nearby crossings', () => {
    const endpointCrossing = generatePathWithJumps(
      [{ X: 0, Y: 0 }, { X: 100, Y: 0 }],
      ['M 4 -50 L 4 50', 'M 0 0 L 0 50'],
    );
    const duplicateCrossings = generatePathWithJumps(
      [{ X: 0, Y: 0 }, { X: 100, Y: 0 }],
      ['M 50 -50 L 50 50', 'M 50 -30 L 50 30', 'M 55 -50 L 55 50'],
    );

    expect(endpointCrossing).not.toContain(' A 6 6 ');
    expect(duplicateCrossings.match(/ A 6 6 /g)).toHaveLength(1);
  });

  it('allows a crossing at an internal elbow corner and deduplicates its adjacent segments', () => {
    const internalCornerCrossing = generatePathWithJumps(
      [{ X: 0, Y: 20 }, { X: 100, Y: 120 }],
      ['M 40 0 L 40 60 L 90 60'],
    );

    expect(internalCornerCrossing.match(/ A 6 6 /g)).toHaveLength(1);
  });

  it('bridges once when the current elbow corner crosses an earlier straight connector', () => {
    const currentElbowCrossing = generatePathWithJumps(
      [{ X: 0, Y: 20 }, { X: 40, Y: 60 }, { X: 90, Y: 60 }],
      ['M 40 0 L 40 120'],
    );

    expect(currentElbowCrossing.match(/ A 6 6 /g)).toHaveLength(1);
    expect(currentElbowCrossing).toContain(' L 35.757359312880716 55.757359312880716 A 6 6 0 0 1 46 60');
  });

  it('prevents reverse travel near a corner bridge and allows a sufficiently distant outgoing bridge', () => {
    const nearbyAndBoundaryCrossings = generatePathWithJumps(
      [{ X: 0, Y: 20 }, { X: 40, Y: 60 }, { X: 90, Y: 60 }],
      ['M 40 0 L 40 120', 'M 50 0 L 50 120', 'M 52 0 L 52 120'],
    );
    const distantCrossing = generatePathWithJumps(
      [{ X: 0, Y: 20 }, { X: 40, Y: 60 }, { X: 90, Y: 60 }],
      ['M 40 0 L 40 120', 'M 60 0 L 60 120'],
    );

    expect(nearbyAndBoundaryCrossings.match(/ A 6 6 /g)).toHaveLength(1);
    expect(distantCrossing.match(/ A 6 6 /g)).toHaveLength(2);
    expect(nearbyAndBoundaryCrossings).not.toContain(' L 44 60');
  });
});
