
import { Coordinates, LinkType, NodeData, NodeType, type LinkData } from '../types';

export interface SegmentHandle extends Coordinates {
    isVertical: boolean;
    handleIndex: number;
}

export const UNIT_PROCESS_HEADER_HEIGHT = 20;

type ConnectionAnchorNode = Pick<NodeData, 'X' | 'Y' | 'WIDTH' | 'HEIGHT'>
  & Partial<Pick<NodeData, 'TYPE' | 'PROCESS_ID'>>;

/** Returns visible connection guide anchors for one process object. */
export function getConnectionAnchorCandidates(node: ConnectionAnchorNode, includeUnitProcessIdAnchors = true): Coordinates[] {
  const anchors: Coordinates[] = [
    { X: 0.5, Y: 0 },
    { X: 1, Y: 0.5 },
    { X: 0.5, Y: 1 },
    { X: 0, Y: 0.5 },
  ];

  if (includeUnitProcessIdAnchors && node.TYPE === NodeType.UNIT_PROCESS && node.PROCESS_ID) {
    const processIdCenterY = Math.min(1, UNIT_PROCESS_HEADER_HEIGHT / 2 / node.HEIGHT);
    anchors.push({ X: 0, Y: processIdCenterY }, { X: 1, Y: processIdCenterY });
  }

  return anchors;
}

export const isPointInRect = (x: number, y: number, rect: { X: number, Y: number, WIDTH: number, HEIGHT: number }): boolean => {
    return x >= rect.X && x <= rect.X + rect.WIDTH && y >= rect.Y && y <= rect.Y + rect.HEIGHT;
};

export const isPointOnRectBorder = (x: number, y: number, rect: { X: number, Y: number, WIDTH: number, HEIGHT: number }, tolerance: number = 5): boolean => {
    // Check Left
    if (Math.abs(x - rect.X) <= tolerance && y >= rect.Y - tolerance && y <= rect.Y + rect.HEIGHT + tolerance) return true;
    // Check Right
    if (Math.abs(x - (rect.X + rect.WIDTH)) <= tolerance && y >= rect.Y - tolerance && y <= rect.Y + rect.HEIGHT + tolerance) return true;
    // Check Top
    if (Math.abs(y - rect.Y) <= tolerance && x >= rect.X - tolerance && x <= rect.X + rect.WIDTH + tolerance) return true;
    // Check Bottom
    if (Math.abs(y - (rect.Y + rect.HEIGHT)) <= tolerance && x >= rect.X - tolerance && x <= rect.X + rect.WIDTH + tolerance) return true;
    return false;
};

/** Finds the closest valid border anchor, including fixed circular and Process ID side-center anchors. */
export const getNearestPerimeterPoint = (node: ConnectionAnchorNode, targetX: number, targetY: number, includeUnitProcessIdAnchors = true): Coordinates => {
  if (node.TYPE === NodeType.DECISION || node.TYPE === NodeType.START || node.TYPE === NodeType.END) {
      const anchors = getConnectionAnchorCandidates(node, includeUnitProcessIdAnchors);

      return anchors.reduce((nearest, candidate) => {
          const nearestX = node.X + node.WIDTH * nearest.X;
          const nearestY = node.Y + node.HEIGHT * nearest.Y;
          const candidateX = node.X + node.WIDTH * candidate.X;
          const candidateY = node.Y + node.HEIGHT * candidate.Y;
          const nearestDistance = (nearestX - targetX) ** 2 + (nearestY - targetY) ** 2;
          const candidateDistance = (candidateX - targetX) ** 2 + (candidateY - targetY) ** 2;
          return candidateDistance < nearestDistance ? candidate : nearest;
      }, anchors[0]);
  }

  const relativeX = targetX - node.X;
  const relativeY = targetY - node.Y;
  const distanceLeft = Math.abs(relativeX);
  const distanceRight = Math.abs(node.WIDTH - relativeX);
  const distanceTop = Math.abs(relativeY);
  const distanceBottom = Math.abs(node.HEIGHT - relativeY);
  const nearestDistance = Math.min(distanceLeft, distanceRight, distanceTop, distanceBottom);
  const midpointSnapThreshold = 0.07;
  let anchorX = 0;
  let anchorY = 0;

  if (nearestDistance === distanceLeft) {
      anchorY = relativeY / node.HEIGHT;
  } else if (nearestDistance === distanceRight) {
      anchorX = 1;
      anchorY = relativeY / node.HEIGHT;
  } else if (nearestDistance === distanceTop) {
      anchorX = relativeX / node.WIDTH;
  } else {
      anchorX = relativeX / node.WIDTH;
      anchorY = 1;
  }

  anchorX = Math.max(0, Math.min(1, anchorX));
  anchorY = Math.max(0, Math.min(1, anchorY));

  if (Math.abs(anchorX - 0.5) < midpointSnapThreshold) anchorX = 0.5;
  if (Math.abs(anchorY - 0.5) < midpointSnapThreshold) anchorY = 0.5;

  if (
    includeUnitProcessIdAnchors
    && node.TYPE === NodeType.UNIT_PROCESS
    && node.PROCESS_ID
    && (anchorX === 0 || anchorX === 1)
    && Math.abs(targetY - (node.Y + UNIT_PROCESS_HEADER_HEIGHT / 2)) <= 10
  ) {
    anchorY = Math.min(1, UNIT_PROCESS_HEADER_HEIGHT / 2 / node.HEIGHT);
  }

  return { X: anchorX, Y: anchorY };
};

export const getCenter = (node: NodeData): Coordinates => {
  return {
    X: node.X + node.WIDTH / 2,
    Y: node.Y + node.HEIGHT / 2,
  };
};

export const getAbsoluteAnchor = (node: NodeData, relative: Coordinates | undefined): Coordinates => {
  if (!relative) return getCenter(node);
  return {
    X: node.X + node.WIDTH * relative.X,
    Y: node.Y + node.HEIGHT * relative.Y
  };
};

export interface NodePositionUpdate {
  id: string;
  x: number;
  y: number;
}

/**
 * Snaps a moving selection so near-horizontal or near-vertical Straight Lines
 * become mathematically axis-aligned without changing the selection's shape.
 */
export function snapNodeMoveToStraightLinks(
  nodes: NodeData[],
  links: LinkData[],
  updates: NodePositionUpdate[],
  threshold = 5,
): NodePositionUpdate[] {
  if (updates.length === 0 || threshold < 0) return updates;

  const movedIds = new Set(updates.map(update => update.id));
  const updateById = new Map(updates.map(update => [update.id, update]));
  const proposedNodes = new Map(nodes.map(node => {
    const update = updateById.get(node.ID);
    return [node.ID, update ? { ...node, X: update.x, Y: update.y } : node];
  }));
  const candidates: Array<{ axis: 'x' | 'y'; correction: number }> = [];

  links.forEach(link => {
    if (link.TYPE !== LinkType.STRAIGHT) return;
    const sourceMoved = movedIds.has(link.SOURCE_ID);
    const targetMoved = movedIds.has(link.TARGET_ID);
    if (sourceMoved === targetMoved) return;

    const source = proposedNodes.get(link.SOURCE_ID);
    const target = proposedNodes.get(link.TARGET_ID);
    if (!source || !target) return;

    const facing = getFacingConnectionAnchors(source, target);
    const sourceAnchor = link.SOURCE_ANCHOR
      ? normalizeConnectionAnchor(source, link.SOURCE_ANCHOR)
      : facing.source;
    const targetAnchor = link.TARGET_ANCHOR
      ? normalizeConnectionAnchor(target, link.TARGET_ANCHOR)
      : facing.target;
    const start = getAbsoluteAnchor(source, sourceAnchor);
    const end = getAbsoluteAnchor(target, targetAnchor);
    const deltaX = end.X - start.X;
    const deltaY = end.Y - start.Y;

    if (Math.abs(deltaY) <= threshold && Math.abs(deltaX) >= Math.abs(deltaY)) {
      candidates.push({ axis: 'y', correction: sourceMoved ? deltaY : -deltaY });
    } else if (Math.abs(deltaX) <= threshold && Math.abs(deltaY) > Math.abs(deltaX)) {
      candidates.push({ axis: 'x', correction: sourceMoved ? deltaX : -deltaX });
    }
  });

  if (candidates.length === 0) return updates;
  const selected = candidates.reduce((best, candidate) =>
    Math.abs(candidate.correction) < Math.abs(best.correction) ? candidate : best,
  );

  return updates.map(update => ({
    ...update,
    x: selected.axis === 'x' ? update.x + selected.correction : update.x,
    y: selected.axis === 'y' ? update.y + selected.correction : update.y,
  }));
}

/** Normalizes a stored relative anchor onto the object's currently valid perimeter positions. */
export function normalizeConnectionAnchor(node: NodeData, relative: Coordinates): Coordinates {
  const absolute = getAbsoluteAnchor(node, relative);
  return getNearestPerimeterPoint(node, absolute.X, absolute.Y);
}

/** Selects matching side-center anchors from the dominant direction between two nodes. */
export const getFacingConnectionAnchors = (source: NodeData, target: NodeData): { source: Coordinates, target: Coordinates } => {
  const sourceCenter = getCenter(source);
  const targetCenter = getCenter(target);
  const deltaX = targetCenter.X - sourceCenter.X;
  const deltaY = targetCenter.Y - sourceCenter.Y;

  if (Math.abs(deltaX) >= Math.abs(deltaY)) {
      return deltaX >= 0
          ? { source: { X: 1, Y: 0.5 }, target: { X: 0, Y: 0.5 } }
          : { source: { X: 0, Y: 0.5 }, target: { X: 1, Y: 0.5 } };
  }

  return deltaY >= 0
      ? { source: { X: 0.5, Y: 1 }, target: { X: 0.5, Y: 0 } }
      : { source: { X: 0.5, Y: 0 }, target: { X: 0.5, Y: 1 } };
};

const getAnchorSide = (rel: Coordinates): 'top' | 'bottom' | 'left' | 'right' => {
  const distLeft = Math.abs(rel.X);
  const distRight = Math.abs(rel.X - 1);
  const distTop = Math.abs(rel.Y);
  const distBottom = Math.abs(rel.Y - 1);

  const min = Math.min(distLeft, distRight, distTop, distBottom);
  
  if (min === distLeft) return 'left';
  if (min === distRight) return 'right';
  if (min === distTop) return 'top';
  return 'bottom';
};

/** Returns a proper crossing or the midpoint of one collinear overlap. */
const getSegmentIntersection = (p1: Coordinates, p2: Coordinates, p3: Coordinates, p4: Coordinates): Coordinates | null => {
    const rx = p2.X - p1.X;
    const ry = p2.Y - p1.Y;
    const sx = p4.X - p3.X;
    const sy = p4.Y - p3.Y;
    const cross = rx * sy - ry * sx;
    const qpx = p3.X - p1.X;
    const qpy = p3.Y - p1.Y;
    const epsilon = 0.0001;

    // Parallel non-collinear segments never meet; collinear segments use one stable overlap midpoint.
    if (Math.abs(cross) < epsilon) {
        if (Math.abs(qpx * ry - qpy * rx) >= epsilon) return null;
        const lengthSquared = rx * rx + ry * ry;
        if (lengthSquared < epsilon) return null;
        const t0 = (qpx * rx + qpy * ry) / lengthSquared;
        const t1 = t0 + (sx * rx + sy * ry) / lengthSquared;
        const overlapStart = Math.max(0, Math.min(t0, t1));
        const overlapEnd = Math.min(1, Math.max(t0, t1));
        if (overlapStart > overlapEnd) return null;
        const midpoint = (overlapStart + overlapEnd) / 2;
        return { X: p1.X + midpoint * rx, Y: p1.Y + midpoint * ry };
    }

    // Non-parallel segments meet only when both finite segment parameters are in range.
    const currentParameter = (qpx * sy - qpy * sx) / cross;
    const obstacleParameter = (qpx * ry - qpy * rx) / cross;
    if (currentParameter < 0 || currentParameter > 1 || obstacleParameter < 0 || obstacleParameter > 1) return null;
    return { X: p1.X + currentParameter * rx, Y: p1.Y + currentParameter * ry };
};

/** Parses the basic M/L connector representation into ordered segment vertices. */
/** Parses the basic M/L connector representation into ordered segment vertices. */
export const parsePathToPoints = (pathStr: string): Coordinates[] => {
    if (!pathStr) return [];
    // Simple parser for M and L commands
    const parts = pathStr.trim().replace(/M|L/g, '').split(/\s+/).filter(x => x !== '');
    const points: Coordinates[] = [];
    for(let i=0; i<parts.length; i+=2) {
        if(parts[i+1] !== undefined) {
            points.push({ X: parseFloat(parts[i]), Y: parseFloat(parts[i+1]) });
        }
    }
    return points;
};

/** Adds deterministic circular bridge arcs where this connector crosses earlier basic paths. */
export const generatePathWithJumps = (
    currentPathPoints: Coordinates[], 
    otherLinkPaths: string[]
): string => {
    if (currentPathPoints.length < 2) return '';

    // Preserve connector-level endpoint metadata so internal elbow corners remain valid crossings.
    const otherSegments: {p1: Coordinates, p2: Coordinates, isConnectorStart: boolean, isConnectorEnd: boolean}[] = [];
    for (const pStr of otherLinkPaths) {
        const pts = parsePathToPoints(pStr);
        for (let i = 0; i < pts.length - 1; i++) {
            otherSegments.push({
                p1: pts[i],
                p2: pts[i+1],
                isConnectorStart: i === 0,
                isConnectorEnd: i === pts.length - 2,
            });
        }
    }

    const JUMP_RADIUS = 6;
    const ENDPOINT_CLEARANCE = JUMP_RADIUS + 2;
    const MIN_JUMP_SPACING = JUMP_RADIUS * 2 + 2;
    let finalPath = `M ${currentPathPoints[0].X} ${currentPathPoints[0].Y}`;
    let occupiedCurrentSegmentStart = 0;

    for (let i = 0; i < currentPathPoints.length - 1; i++) {
        const p1 = currentPathPoints[i];
        const p2 = currentPathPoints[i+1];
        const deltaX = p2.X - p1.X;
        const deltaY = p2.Y - p1.Y;
        const segmentLength = Math.hypot(deltaX, deltaY);
        if (segmentLength < 0.0001) continue;
        const protectedCurrentSegmentStart = occupiedCurrentSegmentStart;
        occupiedCurrentSegmentStart = 0;

        // Collect crossings that leave enough straight line on both involved segments for a full bridge.
        const intersections: { pt: Coordinates, dist: number }[] = [];
        for (const seg of otherSegments) {
            const intersect = getSegmentIntersection(p1, p2, seg.p1, seg.p2);
            if (!intersect) continue;
            const currentStartDistance = Math.hypot(intersect.X - p1.X, intersect.Y - p1.Y);
            const currentEndDistance = Math.hypot(intersect.X - p2.X, intersect.Y - p2.Y);
            const obstacleStartDistance = Math.hypot(intersect.X - seg.p1.X, intersect.Y - seg.p1.Y);
            const obstacleEndDistance = Math.hypot(intersect.X - seg.p2.X, intersect.Y - seg.p2.Y);
            const nearCurrentConnectorStart = i === 0 && currentStartDistance <= ENDPOINT_CLEARANCE;
            const nearCurrentConnectorEnd = i === currentPathPoints.length - 2 && currentEndDistance <= ENDPOINT_CLEARANCE;
            const alreadyHandledAtPreviousCorner = i > 0 && (
                protectedCurrentSegmentStart > 0
                    ? currentStartDistance - JUMP_RADIUS <= protectedCurrentSegmentStart
                    : currentStartDistance < 0.0001
            );
            const nearObstacleConnectorStart = seg.isConnectorStart && obstacleStartDistance <= ENDPOINT_CLEARANCE;
            const nearObstacleConnectorEnd = seg.isConnectorEnd && obstacleEndDistance <= ENDPOINT_CLEARANCE;
            if (nearCurrentConnectorStart || nearCurrentConnectorEnd || alreadyHandledAtPreviousCorner || nearObstacleConnectorStart || nearObstacleConnectorEnd) continue;
            intersections.push({ pt: intersect, dist: currentStartDistance });
        }

        // Sort, deduplicate identical crossings, and merge bridge arcs that would overlap visually.
        intersections.sort((a, b) => a.dist - b.dist);
        const separatedIntersections: { pt: Coordinates, dist: number }[] = [];
        intersections.forEach(intersection => {
            const previous = separatedIntersections.at(-1);
            if (!previous || intersection.dist - previous.dist >= MIN_JUMP_SPACING) separatedIntersections.push(intersection);
        });

        if (separatedIntersections.length === 0) {
            finalPath += ` L ${p2.X} ${p2.Y}`;
        } else {
            const unitX = deltaX / segmentLength;
            const unitY = deltaY / segmentLength;
            let endedWithCornerBridge = false;
            for (const { pt } of separatedIntersections) {
                const isInternalCurrentCorner = i < currentPathPoints.length - 2
                    && Math.hypot(pt.X - p2.X, pt.Y - p2.Y) < 0.0001;
                if (isInternalCurrentCorner) {
                    const nextPoint = currentPathPoints[i + 2];
                    const nextDeltaX = nextPoint.X - p2.X;
                    const nextDeltaY = nextPoint.Y - p2.Y;
                    const nextLength = Math.hypot(nextDeltaX, nextDeltaY);
                    if (nextLength >= 0.0001) {
                        const jumpStart = { X: pt.X - unitX * JUMP_RADIUS, Y: pt.Y - unitY * JUMP_RADIUS };
                        const jumpEnd = { X: pt.X + (nextDeltaX / nextLength) * JUMP_RADIUS, Y: pt.Y + (nextDeltaY / nextLength) * JUMP_RADIUS };
                        finalPath += ` L ${jumpStart.X} ${jumpStart.Y}`;
                        finalPath += ` A ${JUMP_RADIUS} ${JUMP_RADIUS} 0 0 1 ${jumpEnd.X} ${jumpEnd.Y}`;
                        occupiedCurrentSegmentStart = JUMP_RADIUS;
                        endedWithCornerBridge = true;
                        break;
                    }
                }
                const jumpStart = { X: pt.X - unitX * JUMP_RADIUS, Y: pt.Y - unitY * JUMP_RADIUS };
                const jumpEnd = { X: pt.X + unitX * JUMP_RADIUS, Y: pt.Y + unitY * JUMP_RADIUS };
                finalPath += ` L ${jumpStart.X} ${jumpStart.Y}`;
                finalPath += ` A ${JUMP_RADIUS} ${JUMP_RADIUS} 0 0 1 ${jumpEnd.X} ${jumpEnd.Y}`;
            }
            if (!endedWithCornerBridge) finalPath += ` L ${p2.X} ${p2.Y}`;
        }
    }

    return finalPath;
};

// Quadrants: 1=Right/Up, 2=Left/Up, 3=Left/Down, 4=Right/Down
const getQuadrant = (start: Coordinates, end: Coordinates) => {
    const isRight = end.X >= start.X;
    const isDown = end.Y >= start.Y;

    if (isRight && !isDown) return 1; // Right/Up (dy < 0)
    if (!isRight && !isDown) return 2; // Left/Up (dy < 0)
    if (!isRight && isDown) return 3; // Left/Down (dy > 0)
    return 4; // Right/Down (dy > 0)
};

/** Preserves the previous route model as a compatibility fallback for persisted control points. */
const getLegacySmartElbowPath = (
  start: Coordinates, 
  end: Coordinates, 
  startSide: 'top'|'bottom'|'left'|'right', 
  endSide: 'top'|'bottom'|'left'|'right',
  controlPoints: number[] = []
): { path: string, points: Coordinates[], segmentHandles: SegmentHandle[] } => {
  
  const GAP = 20;
  const quadrant = getQuadrant(start, end);
  const points: Coordinates[] = [start];
  const handles: SegmentHandle[] = [];

  // Helper to get control point val or default
  const val = (idx: number, def: number) => controlPoints[idx] !== undefined ? controlPoints[idx] : def;
  
  const key = `${startSide}-${endSide}`;

  switch(key) {
      // START: TOP (Moves Up)
      case 'top-top': {
          const defaultY = Math.min(start.Y, end.Y) - GAP;
          const y = val(0, defaultY);
          points.push({ X: start.X, Y: y });
          points.push({ X: end.X, Y: y });
          handles.push({ X: (start.X + end.X)/2, Y: y, isVertical: false, handleIndex: 0 });
          break;
      }
      
      case 'top-right': { 
          if (quadrant === 2) { 
               // Q2: 상->좌 (L-Shape)
               points.push({ X: start.X, Y: end.Y });
          } else {
               const defaultY = start.Y - GAP;
               const y = val(0, defaultY);
               const defaultX = end.X + GAP;
               const x = val(1, defaultX);
               
               if (quadrant === 1) { // Q1: 상->우->상->좌
                  points.push({ X: start.X, Y: y });
                  points.push({ X: x, Y: y });
                  points.push({ X: x, Y: end.Y });
                  handles.push({ X: (start.X + x)/2, Y: y, isVertical: false, handleIndex: 0 }); 
                  handles.push({ X: x, Y: (y + end.Y)/2, isVertical: true, handleIndex: 1 });
               } else if (quadrant === 3) { // Q3: 상->좌->하->좌
                   points.push({ X: start.X, Y: y });
                   points.push({ X: x, Y: y });
                   points.push({ X: x, Y: end.Y });
                   handles.push({ X: (start.X + x)/2, Y: y, isVertical: false, handleIndex: 0 });
                   handles.push({ X: x, Y: (y + end.Y)/2, isVertical: true, handleIndex: 1 });
               } else { // Q4: 상->우->하->좌
                   points.push({ X: start.X, Y: y });
                   points.push({ X: x, Y: y });
                   points.push({ X: x, Y: end.Y });
                   handles.push({ X: (start.X + x)/2, Y: y, isVertical: false, handleIndex: 0 });
                   handles.push({ X: x, Y: (y + end.Y)/2, isVertical: true, handleIndex: 1 });
               }
          }
          break;
      }

      case 'top-bottom': { 
          if (quadrant === 1) { // Q1: 상->우->상 (Z-Shape)
              const y = val(0, (start.Y + end.Y) / 2);
              points.push({ X: start.X, Y: y });
              points.push({ X: end.X, Y: y });
              handles.push({ X: (start.X+end.X)/2, Y: y, isVertical: false, handleIndex: 0 });
          } else if (quadrant === 2) { // Q2: 상->좌->상 (Z-Shape)
              const y = val(0, (start.Y + end.Y) / 2);
              points.push({ X: start.X, Y: y });
              points.push({ X: end.X, Y: y });
              handles.push({ X: (start.X+end.X)/2, Y: y, isVertical: false, handleIndex: 0 });
          } else if (quadrant === 3) { // Q3: 상->좌->하->좌->상 (Wrap)
              const defaultY1 = start.Y - GAP;
              const y1 = val(0, defaultY1); 
              const defaultMidX = (start.X + end.X) / 2;
              const midX = val(1, defaultMidX); 
              const defaultY2 = end.Y + GAP;
              const y2 = val(2, defaultY2); 

              points.push({ X: start.X, Y: y1 });
              points.push({ X: midX, Y: y1 });
              points.push({ X: midX, Y: y2 });
              points.push({ X: end.X, Y: y2 });
              
              handles.push({ X: (start.X + midX)/2, Y: y1, isVertical: false, handleIndex: 0 });
              handles.push({ X: midX, Y: (y1 + y2)/2, isVertical: true, handleIndex: 1 });
              handles.push({ X: (midX + end.X)/2, Y: y2, isVertical: false, handleIndex: 2 });
          } else { // Q4: 상->우->하->우->상 (Wrap)
              const defaultY1 = start.Y - GAP;
              const y1 = val(0, defaultY1);
              const defaultMidX = (start.X + end.X) / 2;
              const midX = val(1, defaultMidX);
              const defaultY2 = end.Y + GAP;
              const y2 = val(2, defaultY2);

              points.push({ X: start.X, Y: y1 });
              points.push({ X: midX, Y: y1 });
              points.push({ X: midX, Y: y2 });
              points.push({ X: end.X, Y: y2 });

              handles.push({ X: (start.X + midX)/2, Y: y1, isVertical: false, handleIndex: 0 });
              handles.push({ X: midX, Y: (y1 + y2)/2, isVertical: true, handleIndex: 1 });
              handles.push({ X: (midX + end.X)/2, Y: y2, isVertical: false, handleIndex: 2 });
          }
          break;
      }

      case 'top-left': { 
          if (quadrant === 1) { // Q1: 상->우 (L-Shape)
               points.push({ X: start.X, Y: end.Y });
          } else {
               const defaultY = start.Y - GAP;
               const y = val(0, defaultY);
               const defaultX = end.X - GAP;
               const x = val(1, defaultX);

               points.push({ X: start.X, Y: y });
               points.push({ X: x, Y: y });
               points.push({ X: x, Y: end.Y });
               
               handles.push({ X: (start.X + x)/2, Y: y, isVertical: false, handleIndex: 0 });
               handles.push({ X: x, Y: (y + end.Y)/2, isVertical: true, handleIndex: 1 });
          }
          break;
      }

      // START: RIGHT (Moves Right)
      case 'right-top': {
          if (quadrant === 4) { // Q4: 우->하 (L-Shape)
              points.push({ X: end.X, Y: start.Y });
          } else {
              const defaultX = start.X + GAP;
              const x = val(0, defaultX);
              const cornerY = val(1, end.Y - GAP);

              points.push({ X: x, Y: start.Y });
              points.push({ X: x, Y: cornerY });
              points.push({ X: end.X, Y: cornerY });
              
              handles.push({ X: x, Y: (start.Y + cornerY)/2, isVertical: true, handleIndex: 0 });
              handles.push({ X: (x + end.X)/2, Y: cornerY, isVertical: false, handleIndex: 1 });
          }
          break;
      }

      case 'right-right': {
          const defaultX = Math.max(start.X, end.X) + GAP;
          const x = val(0, defaultX);
          points.push({ X: x, Y: start.Y });
          points.push({ X: x, Y: end.Y });
          handles.push({ X: x, Y: (start.Y + end.Y)/2, isVertical: true, handleIndex: 0 });
          break;
      }

      case 'right-bottom': {
          if (quadrant === 1) { // Q1: 우->상 (L-Shape)
              points.push({ X: end.X, Y: start.Y });
          } else {
              const defaultX = start.X + GAP;
              const x = val(0, defaultX);
              const defaultY = end.Y + GAP;
              const y = val(1, defaultY);

              points.push({ X: x, Y: start.Y });
              points.push({ X: x, Y: y });
              points.push({ X: end.X, Y: y });
              
              handles.push({ X: x, Y: (start.Y + y)/2, isVertical: true, handleIndex: 0 });
              handles.push({ X: (x + end.X)/2, Y: y, isVertical: false, handleIndex: 1 });
          }
          break;
      }

      case 'right-left': { 
          if (quadrant === 1) { // Q1: Right->Up->Right (Z-Shape)
              const x = val(0, (start.X + end.X)/2);
              points.push({ X: x, Y: start.Y });
              points.push({ X: x, Y: end.Y });
              handles.push({ X: x, Y: (start.Y+end.Y)/2, isVertical: true, handleIndex: 0 });
          } else if (quadrant === 2) { // Q2: 우->상->좌->상->우 (Wrap)
               const defaultX1 = start.X + GAP;
               const x1 = val(0, defaultX1); 
               const defaultMidY = (start.Y + end.Y) / 2;
               const midY = val(1, defaultMidY); 
               const defaultX2 = end.X - GAP;
               const x2 = val(2, defaultX2); 

               points.push({ X: x1, Y: start.Y });
               points.push({ X: x1, Y: midY });
               points.push({ X: x2, Y: midY });
               points.push({ X: x2, Y: end.Y });
               
               handles.push({ X: x1, Y: (start.Y + midY)/2, isVertical: true, handleIndex: 0 });
               handles.push({ X: (x1 + x2)/2, Y: midY, isVertical: false, handleIndex: 1 });
               handles.push({ X: x2, Y: (midY + end.Y)/2, isVertical: true, handleIndex: 2 });

          } else if (quadrant === 3) { // Q3: 우->하->좌->하->우 (Wrap)
               const defaultX1 = start.X + GAP;
               const x1 = val(0, defaultX1);
               const defaultMidY = (start.Y + end.Y) / 2;
               const midY = val(1, defaultMidY);
               const defaultX2 = end.X - GAP;
               const x2 = val(2, defaultX2);

               points.push({ X: x1, Y: start.Y });
               points.push({ X: x1, Y: midY });
               points.push({ X: x2, Y: midY });
               points.push({ X: x2, Y: end.Y });

               handles.push({ X: x1, Y: (start.Y + midY)/2, isVertical: true, handleIndex: 0 });
               handles.push({ X: (x1 + x2)/2, Y: midY, isVertical: false, handleIndex: 1 });
               handles.push({ X: x2, Y: (midY + end.Y)/2, isVertical: true, handleIndex: 2 });
          } else { // Q4: Right->Down->Right (Z-Shape)
             const x = val(0, (start.X + end.X)/2);
             points.push({ X: x, Y: start.Y });
             points.push({ X: x, Y: end.Y });
             handles.push({ X: x, Y: (start.Y+end.Y)/2, isVertical: true, handleIndex: 0 });
          }
          break;
      }

      // START: BOTTOM (Moves Down)
      case 'bottom-top': { 
          if (quadrant === 1) { // Q1: 하->우->상->우->하 (Wrap)
              const defaultY1 = start.Y + GAP;
              const y1 = val(0, defaultY1);
              const defaultMidX = (start.X + end.X) / 2;
              const midX = val(1, defaultMidX);
              const defaultY2 = end.Y - GAP;
              const y2 = val(2, defaultY2);

              points.push({ X: start.X, Y: y1 });
              points.push({ X: midX, Y: y1 });
              points.push({ X: midX, Y: y2 });
              points.push({ X: end.X, Y: y2 });

              handles.push({ X: (start.X + midX)/2, Y: y1, isVertical: false, handleIndex: 0 });
              handles.push({ X: midX, Y: (y1 + y2)/2, isVertical: true, handleIndex: 1 });
              handles.push({ X: (midX + end.X)/2, Y: y2, isVertical: false, handleIndex: 2 });
          } else if (quadrant === 2) { // Q2: Wraparound
              const defaultY1 = start.Y + GAP;
              const y1 = val(0, defaultY1); 
              const defaultMidX = (start.X + end.X) / 2;
              const midX = val(1, defaultMidX); 
              const defaultY2 = end.Y - GAP;
              const y2 = val(2, defaultY2); 

              points.push({ X: start.X, Y: y1 });
              points.push({ X: midX, Y: y1 });
              points.push({ X: midX, Y: y2 });
              points.push({ X: end.X, Y: y2 });

              handles.push({ X: (start.X + midX)/2, Y: y1, isVertical: false, handleIndex: 0 });
              handles.push({ X: midX, Y: (y1 + y2)/2, isVertical: true, handleIndex: 1 });
              handles.push({ X: (midX + end.X)/2, Y: y2, isVertical: false, handleIndex: 2 });
          } else { // Q3/Q4: the target is below, so a direct Z route is sufficient.
               const y = val(0, (start.Y + end.Y) / 2);
               points.push({ X: start.X, Y: y });
               points.push({ X: end.X, Y: y });
               handles.push({ X: (start.X+end.X)/2, Y: y, isVertical: false, handleIndex: 0 });
          }
          break;
      }

      case 'bottom-right': {
          if (quadrant === 3) { // Q3: 하->좌 (L-Shape)
              points.push({ X: start.X, Y: end.Y });
          } else {
              const defaultY = start.Y + GAP;
              const y = val(0, defaultY);
              const defaultX = end.X + GAP;
              const x = val(1, defaultX);

              points.push({ X: start.X, Y: y });
              points.push({ X: x, Y: y });
              points.push({ X: x, Y: end.Y });
              
              handles.push({ X: (start.X + x)/2, Y: y, isVertical: false, handleIndex: 0 });
              handles.push({ X: x, Y: (y + end.Y)/2, isVertical: true, handleIndex: 1 });
          }
          break;
      }

      case 'bottom-bottom': {
          // U-Shape
          const defaultY = Math.max(start.Y, end.Y) + GAP;
          const y = val(0, defaultY);
          points.push({ X: start.X, Y: y });
          points.push({ X: end.X, Y: y });
          handles.push({ X: (start.X+end.X)/2, Y: y, isVertical: false, handleIndex: 0 });
          break;
      }

      case 'bottom-left': {
          if (quadrant === 4) { // Q4: 하->우 (L-Shape)
              points.push({ X: start.X, Y: end.Y });
          } else {
              const defaultY = start.Y + GAP;
              const y = val(0, defaultY);
              const defaultX = end.X - GAP;
              const x = val(1, defaultX);

              points.push({ X: start.X, Y: y });
              points.push({ X: x, Y: y });
              points.push({ X: x, Y: end.Y });
              
              handles.push({ X: (start.X + x)/2, Y: y, isVertical: false, handleIndex: 0 });
              handles.push({ X: x, Y: (y + end.Y)/2, isVertical: true, handleIndex: 1 });
          }
          break;
      }

      // START: LEFT (Moves Left)
      case 'left-top': {
          if (quadrant === 2) { // Q2: 좌->상->우->하 (Wrap)
              const defaultX = end.X - GAP;
              const x = val(0, defaultX);
              const defaultY = end.Y - GAP; 
              const y = val(1, defaultY);
              
              points.push({ X: x, Y: start.Y });
              points.push({ X: x, Y: y });
              points.push({ X: end.X, Y: y });
              
              handles.push({ X: x, Y: (start.Y + y)/2, isVertical: true, handleIndex: 0 });
              handles.push({ X: (x + end.X)/2, Y: y, isVertical: false, handleIndex: 1 });

          } else if (quadrant === 3) { // Q3: 좌->하 (L-Shape)
              points.push({ X: end.X, Y: start.Y });
          } else {
              // Q1, Q4
              const defaultX = start.X - GAP;
              const x = val(0, defaultX);
              const defaultY = end.Y - GAP;
              const y = val(1, defaultY);

              points.push({ X: x, Y: start.Y });
              points.push({ X: x, Y: y });
              points.push({ X: end.X, Y: y });
              
              handles.push({ X: x, Y: (start.Y + y)/2, isVertical: true, handleIndex: 0 });
              handles.push({ X: (x + end.X)/2, Y: y, isVertical: false, handleIndex: 1 });
          }
          break;
      }

      case 'left-right': {
          if (quadrant === 1) { // Q1: Left->Up->Right->Up->Left (Wrap Around Top)
               const defaultX1 = start.X - GAP;
               const x1 = val(1, defaultX1);
               const defaultY1 = start.Y - GAP;
               const y1 = val(0, defaultY1); 
               const defaultX2 = end.X + GAP;
               const x2 = val(2, defaultX2); 

               points.push({ X: x1, Y: start.Y });
               points.push({ X: x1, Y: y1 });
               points.push({ X: x2, Y: y1 });
               points.push({ X: x2, Y: end.Y });
               
               handles.push({ X: x1, Y: (start.Y + y1)/2, isVertical: true, handleIndex: 1 });
               handles.push({ X: (x1+x2)/2, Y: y1, isVertical: false, handleIndex: 0 });
               handles.push({ X: x2, Y: (y1 + end.Y)/2, isVertical: true, handleIndex: 2 });

          } else if (quadrant === 2) { // Q2: Left->Up->Left (Z-Shape)
               const midX = val(0, (start.X + end.X) / 2);
               points.push({ X: midX, Y: start.Y });
               points.push({ X: midX, Y: end.Y });
               handles.push({ X: midX, Y: (start.Y + end.Y)/2, isVertical: true, handleIndex: 0 });
          } else if (quadrant === 3) { // Q3: Left->Down->Left (Z-Shape)
               const midX = val(0, (start.X + end.X) / 2);
               points.push({ X: midX, Y: start.Y });
               points.push({ X: midX, Y: end.Y });
               handles.push({ X: midX, Y: (start.Y + end.Y)/2, isVertical: true, handleIndex: 0 });
          } else { // Q4: Left->Down->Right->Down->Left (Wrap Around Bottom)
               const defaultX1 = start.X - GAP;
               const x1 = val(1, defaultX1); 
               const defaultY1 = start.Y + GAP;
               const y1 = val(0, defaultY1); 
               const defaultX2 = end.X + GAP;
               const x2 = val(2, defaultX2);

               points.push({ X: x1, Y: start.Y });
               points.push({ X: x1, Y: y1 });
               points.push({ X: x2, Y: y1 });
               points.push({ X: x2, Y: end.Y });

               handles.push({ X: x1, Y: (start.Y + y1)/2, isVertical: true, handleIndex: 1 });
               handles.push({ X: (x1+x2)/2, Y: y1, isVertical: false, handleIndex: 0 });
               handles.push({ X: x2, Y: (y1 + end.Y)/2, isVertical: true, handleIndex: 2 });
          }
          break;
      }

      case 'left-bottom': {
          if (quadrant === 2) { // Q2: 좌->상 (L-Shape)
              points.push({ X: end.X, Y: start.Y });
          } else {
              const defaultX = start.X - GAP;
              const x = val(0, defaultX);
              const defaultY = end.Y + GAP;
              const y = val(1, defaultY);

              points.push({ X: x, Y: start.Y });
              points.push({ X: x, Y: y });
              points.push({ X: end.X, Y: y });
              
              handles.push({ X: x, Y: (start.Y + y)/2, isVertical: true, handleIndex: 0 });
              handles.push({ X: (x + end.X)/2, Y: y, isVertical: false, handleIndex: 1 });
          }
          break;
      }

      case 'left-left': {
          const defaultX = Math.min(start.X, end.X) - GAP;
          const x = val(0, defaultX);
          points.push({ X: x, Y: start.Y });
          points.push({ X: x, Y: end.Y });
          handles.push({ X: x, Y: (start.Y+end.Y)/2, isVertical: true, handleIndex: 0 });
          break;
      }
  }

  points.push(end);

  // Remove collinear duplicates
  const optimized: Coordinates[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
      const prev = optimized[optimized.length - 1];
      const curr = points[i];
      if (Math.abs(prev.X - curr.X) < 0.1 && Math.abs(prev.Y - curr.Y) < 0.1) continue;
      
      if (optimized.length > 1) {
          const prevPrev = optimized[optimized.length - 2];
          const isHorz = Math.abs(prevPrev.Y - prev.Y) < 0.1 && Math.abs(prev.Y - curr.Y) < 0.1;
          const isVert = Math.abs(prevPrev.X - prev.X) < 0.1 && Math.abs(prev.X - curr.X) < 0.1;
          if (isHorz || isVert) {
              optimized[optimized.length - 1] = curr;
              continue;
          }
      }
      optimized.push(curr);
  }

  let d = `M ${optimized[0].X} ${optimized[0].Y}`;
  for(let i=1; i<optimized.length; i++) {
      d += ` L ${optimized[i].X} ${optimized[i].Y}`;
  }

  return { path: d, points: optimized, segmentHandles: handles };
};

type ConnectionSide = 'top' | 'bottom' | 'left' | 'right';

interface RoutingRect {
  X: number;
  Y: number;
  WIDTH: number;
  HEIGHT: number;
}

const ELBOW_CLEARANCE = 20;
const GEOMETRY_EPSILON = 0.001;

/** Returns the outward unit vector for one object edge. */
function getSideDirection(side: ConnectionSide): Coordinates {
  switch (side) {
    case 'top': return { X: 0, Y: -1 };
    case 'right': return { X: 1, Y: 0 };
    case 'bottom': return { X: 0, Y: 1 };
    case 'left': return { X: -1, Y: 0 };
  }
}

/** Removes duplicate and collinear vertices without changing the routed shape. */
function optimizeOrthogonalPoints(points: Coordinates[]): Coordinates[] {
  const optimized: Coordinates[] = [];

  points.forEach((point) => {
    const previous = optimized.at(-1);
    if (previous && Math.abs(previous.X - point.X) < GEOMETRY_EPSILON && Math.abs(previous.Y - point.Y) < GEOMETRY_EPSILON) return;

    const beforePrevious = optimized.at(-2);
    if (beforePrevious && previous) {
      const collinearX = Math.abs(beforePrevious.X - previous.X) < GEOMETRY_EPSILON
        && Math.abs(previous.X - point.X) < GEOMETRY_EPSILON;
      const collinearY = Math.abs(beforePrevious.Y - previous.Y) < GEOMETRY_EPSILON
        && Math.abs(previous.Y - point.Y) < GEOMETRY_EPSILON;
      if (collinearX || collinearY) {
        optimized[optimized.length - 1] = point;
        return;
      }
    }

    optimized.push(point);
  });

  return optimized;
}

/** Reports whether an orthogonal segment passes through a rectangle's open interior. */
function segmentCrossesRectInterior(start: Coordinates, end: Coordinates, rect: RoutingRect): boolean {
  const left = rect.X;
  const right = rect.X + rect.WIDTH;
  const top = rect.Y;
  const bottom = rect.Y + rect.HEIGHT;

  if (Math.abs(start.Y - end.Y) < GEOMETRY_EPSILON) {
    if (start.Y <= top + GEOMETRY_EPSILON || start.Y >= bottom - GEOMETRY_EPSILON) return false;
    return Math.max(Math.min(start.X, end.X), left) < Math.min(Math.max(start.X, end.X), right) - GEOMETRY_EPSILON;
  }

  if (Math.abs(start.X - end.X) < GEOMETRY_EPSILON) {
    if (start.X <= left + GEOMETRY_EPSILON || start.X >= right - GEOMETRY_EPSILON) return false;
    return Math.max(Math.min(start.Y, end.Y), top) < Math.min(Math.max(start.Y, end.Y), bottom) - GEOMETRY_EPSILON;
  }

  return true;
}

/** Validates orthogonality, required endpoint directions, and object-interior clearance. */
function isValidDirectedRoute(
  points: Coordinates[],
  sourceDirection: Coordinates,
  targetDirection: Coordinates,
  obstacles: RoutingRect[],
): boolean {
  if (points.length < 2) return false;

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const deltaX = current.X - previous.X;
    const deltaY = current.Y - previous.Y;
    if (Math.abs(deltaX) >= GEOMETRY_EPSILON && Math.abs(deltaY) >= GEOMETRY_EPSILON) return false;
    if (obstacles.some((rect) => segmentCrossesRectInterior(previous, current, rect))) return false;
  }

  const first = points[1];
  const firstDelta = { X: first.X - points[0].X, Y: first.Y - points[0].Y };
  if (firstDelta.X * sourceDirection.X + firstDelta.Y * sourceDirection.Y <= GEOMETRY_EPSILON) return false;

  const last = points.at(-1)!;
  const beforeLast = points.at(-2)!;
  const finalDelta = { X: last.X - beforeLast.X, Y: last.Y - beforeLast.Y };
  const targetApproach = { X: -targetDirection.X, Y: -targetDirection.Y };
  return finalDelta.X * targetApproach.X + finalDelta.Y * targetApproach.Y > GEOMETRY_EPSILON;
}

/** Calculates route length after bend count has been minimized. */
function getOrthogonalRouteLength(points: Coordinates[]): number {
  return points.slice(1).reduce((length, point, index) => {
    const previous = points[index];
    return length + Math.abs(point.X - previous.X) + Math.abs(point.Y - previous.Y);
  }, 0);
}

/** Prefers visually balanced corridors when bend count and length are identical. */
function getOrthogonalRouteBalance(points: Coordinates[], start: Coordinates, end: Coordinates): number {
  const centerX = (start.X + end.X) / 2;
  const centerY = (start.Y + end.Y) / 2;
  return points.slice(1, -1).reduce(
    (distance, point) => distance + Math.abs(point.X - centerX) + Math.abs(point.Y - centerY),
    0,
  );
}

/** Applies persisted draggable segment coordinates to internal route segments. */
function applyElbowControlPoints(points: Coordinates[], controlPoints: number[]): Coordinates[] {
  if (controlPoints.length === 0 || points.length < 4) return points;
  const adjusted = points.map((point) => ({ ...point }));
  let controlIndex = 0;

  for (let index = 1; index < adjusted.length - 2 && controlIndex < controlPoints.length; index += 1) {
    const start = adjusted[index];
    const end = adjusted[index + 1];
    const value = controlPoints[controlIndex];
    if (value === undefined) continue;
    if (Math.abs(start.X - end.X) < GEOMETRY_EPSILON) {
      start.X = value;
      end.X = value;
    } else {
      start.Y = value;
      end.Y = value;
    }
    controlIndex += 1;
  }

  return optimizeOrthogonalPoints(adjusted);
}

/** Builds draggable handles for every internal corridor segment. */
function getElbowSegmentHandles(points: Coordinates[]): SegmentHandle[] {
  const handles: SegmentHandle[] = [];
  let handleIndex = 0;

  for (let index = 1; index < points.length - 2; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const isVertical = Math.abs(start.X - end.X) < GEOMETRY_EPSILON;
    handles.push({
      X: (start.X + end.X) / 2,
      Y: (start.Y + end.Y) / 2,
      isVertical,
      handleIndex,
    });
    handleIndex += 1;
  }

  return handles;
}

/** Creates a basic SVG path from ordered orthogonal vertices. */
function createOrthogonalPath(points: Coordinates[]): string {
  return points.reduce((path, point, index) => `${path}${index === 0 ? 'M' : ' L'} ${point.X} ${point.Y}`, '');
}

/**
 * Routes an elbow connector with the fewest valid bends while enforcing outward source
 * and inward target travel on all four object edges.
 */
export const getSmartElbowPath = (
  start: Coordinates,
  end: Coordinates,
  startSide: ConnectionSide,
  endSide: ConnectionSide,
  controlPoints: number[] = [],
  obstacles: RoutingRect[] = [],
): { path: string, points: Coordinates[], segmentHandles: SegmentHandle[] } => {
  const sourceDirection = getSideDirection(startSide);
  const targetDirection = getSideDirection(endSide);
  const sourceExit = {
    X: start.X + sourceDirection.X * ELBOW_CLEARANCE,
    Y: start.Y + sourceDirection.Y * ELBOW_CLEARANCE,
  };
  const targetExit = {
    X: end.X + targetDirection.X * ELBOW_CLEARANCE,
    Y: end.Y + targetDirection.Y * ELBOW_CLEARANCE,
  };
  const corridorXs = new Set<number>([sourceExit.X, targetExit.X, (sourceExit.X + targetExit.X) / 2]);
  const corridorYs = new Set<number>([sourceExit.Y, targetExit.Y, (sourceExit.Y + targetExit.Y) / 2]);

  obstacles.forEach((rect) => {
    corridorXs.add(rect.X - ELBOW_CLEARANCE);
    corridorXs.add(rect.X + rect.WIDTH + ELBOW_CLEARANCE);
    corridorYs.add(rect.Y - ELBOW_CLEARANCE);
    corridorYs.add(rect.Y + rect.HEIGHT + ELBOW_CLEARANCE);
  });

  const candidates: Coordinates[][] = [
    [start, end],
    [start, sourceExit, targetExit, end],
    [start, sourceExit, { X: targetExit.X, Y: sourceExit.Y }, targetExit, end],
    [start, sourceExit, { X: sourceExit.X, Y: targetExit.Y }, targetExit, end],
  ];

  corridorXs.forEach((x) => {
    candidates.push([start, sourceExit, { X: x, Y: sourceExit.Y }, { X: x, Y: targetExit.Y }, targetExit, end]);
  });
  corridorYs.forEach((y) => {
    candidates.push([start, sourceExit, { X: sourceExit.X, Y: y }, { X: targetExit.X, Y: y }, targetExit, end]);
  });

  const validCandidates = candidates
    .map(optimizeOrthogonalPoints)
    .filter((points) => isValidDirectedRoute(points, sourceDirection, targetDirection, obstacles))
    .sort((left, right) => {
      const bendDifference = (left.length - 2) - (right.length - 2);
      const lengthDifference = getOrthogonalRouteLength(left) - getOrthogonalRouteLength(right);
      return bendDifference
        || lengthDifference
        || getOrthogonalRouteBalance(left, start, end) - getOrthogonalRouteBalance(right, start, end);
    });

  const basePoints = validCandidates[0];
  if (!basePoints) return getLegacySmartElbowPath(start, end, startSide, endSide, controlPoints);

  const adjustedPoints = applyElbowControlPoints(basePoints, controlPoints);
  const finalPoints = isValidDirectedRoute(adjustedPoints, sourceDirection, targetDirection, obstacles)
    ? adjustedPoints
    : basePoints;
  return {
    path: createOrthogonalPath(finalPoints),
    points: finalPoints,
    segmentHandles: getElbowSegmentHandles(finalPoints),
  };
};

export const getStraightPath = (start: Coordinates, end: Coordinates): string => {
  return `M ${start.X} ${start.Y} L ${end.X} ${end.Y}`;
};

export const getLinkPathInfo = (
  source: NodeData, 
  target: NodeData, 
  link: { TYPE: LinkType, SOURCE_ANCHOR?: Coordinates, TARGET_ANCHOR?: Coordinates, CONTROL_POINTS?: number[] },
  obstacles: NodeData[] = []
): { path: string, points: Coordinates[], segmentHandles: SegmentHandle[] } => {
  const facingAnchors = getFacingConnectionAnchors(source, target);
  const sAnchorRel = link.SOURCE_ANCHOR ? normalizeConnectionAnchor(source, link.SOURCE_ANCHOR) : facingAnchors.source;
  const tAnchorRel = link.TARGET_ANCHOR ? normalizeConnectionAnchor(target, link.TARGET_ANCHOR) : facingAnchors.target;

  const start = getAbsoluteAnchor(source, sAnchorRel);
  const end = getAbsoluteAnchor(target, tAnchorRel);

  if (link.TYPE === LinkType.STRAIGHT) {
      const midX = (start.X + end.X) / 2;
      const midY = (start.Y + end.Y) / 2;
      const dx = Math.abs(start.X - end.X);
      const dy = Math.abs(start.Y - end.Y);
      const isVertical = dy > dx;
      
      const handles = [{
           X: midX, Y: midY,
           isVertical: isVertical,
           handleIndex: -1 
      }];
      
      return { path: getStraightPath(start, end), points: [start, end], segmentHandles: handles };
  }

  const startSide = getAnchorSide(sAnchorRel);
  const endSide = getAnchorSide(tAnchorRel);
  
  const cps = link.CONTROL_POINTS || [];
  const routingObstacles = [
    source,
    target,
    ...obstacles.filter((node) => (
      node.ID !== source.ID
      && node.ID !== target.ID
      && !isPointInRect(start.X, start.Y, node)
      && !isPointInRect(end.X, end.Y, node)
    )),
  ];

  return getSmartElbowPath(start, end, startSide, endSide, cps, routingObstacles);
};
