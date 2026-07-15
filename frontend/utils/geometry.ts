
import { Coordinates, LinkType, NodeData, NodeType } from '../types';

export interface SegmentHandle extends Coordinates {
    isVertical: boolean;
    handleIndex: number;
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

/** Finds the closest border position, snapping near each side midpoint while preserving edge sliding. */
export const getNearestPerimeterPoint = (node: {X: number, Y: number, WIDTH: number, HEIGHT: number, TYPE?: string}, targetX: number, targetY: number): Coordinates => {
  if (node.TYPE === NodeType.DECISION) {
      const anchors: Coordinates[] = [
          { X: 0.5, Y: 0 },
          { X: 1, Y: 0.5 },
          { X: 0.5, Y: 1 },
          { X: 0, Y: 0.5 }
      ];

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

const getIntersection = (p1: Coordinates, p2: Coordinates, p3: Coordinates, p4: Coordinates): Coordinates | null => {
    const d = (p2.X - p1.X) * (p4.Y - p3.Y) - (p2.Y - p1.Y) * (p4.X - p3.X);
    if (d === 0) return null;

    const u = ((p3.X - p1.X) * (p4.Y - p3.Y) - (p3.Y - p1.Y) * (p4.X - p3.X)) / d;
    const v = ((p3.X - p1.X) * (p2.Y - p1.Y) - (p3.Y - p1.Y) * (p2.X - p1.X)) / d;

    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        return {
            X: p1.X + u * (p2.X - p1.X),
            Y: p1.Y + u * (p2.Y - p1.Y)
        };
    }
    return null;
};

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

export const generatePathWithJumps = (
    currentPathPoints: Coordinates[], 
    otherLinkPaths: string[]
): string => {
    if (currentPathPoints.length < 2) return '';

    // Convert other paths to segments
    const otherSegments: {p1: Coordinates, p2: Coordinates}[] = [];
    for (const pStr of otherLinkPaths) {
        const pts = parsePathToPoints(pStr);
        for (let i = 0; i < pts.length - 1; i++) {
            otherSegments.push({ p1: pts[i], p2: pts[i+1] });
        }
    }

    let finalPath = `M ${currentPathPoints[0].X} ${currentPathPoints[0].Y}`;
    const JUMP_RADIUS = 6;

    for (let i = 0; i < currentPathPoints.length - 1; i++) {
        const p1 = currentPathPoints[i];
        const p2 = currentPathPoints[i+1];
        
        // Determine orientation of current segment
        const isVertical = Math.abs(p1.X - p2.X) < 0.1;

        // Rule: Only Vertical segments jump over Horizontal segments.
        if (!isVertical) {
             finalPath += ` L ${p2.X} ${p2.Y}`;
             continue;
        }
        
        // Find intersections on this segment (p1 -> p2)
        const intersections: { pt: Coordinates, dist: number }[] = [];
        
        for (const seg of otherSegments) {
            const isObstacleHorizontal = Math.abs(seg.p1.Y - seg.p2.Y) < 0.1;
            
            if (isObstacleHorizontal) {
                const intersect = getIntersection(p1, p2, seg.p1, seg.p2);
                if (intersect) {
                    const distToStart = Math.hypot(intersect.X - p1.X, intersect.Y - p1.Y);
                    const distToEnd = Math.hypot(intersect.X - p2.X, intersect.Y - p2.Y);
                    
                    if (distToStart > 1 && distToEnd > 1) {
                        intersections.push({ pt: intersect, dist: distToStart });
                    }
                }
            }
        }

        intersections.sort((a, b) => a.dist - b.dist);

        if (intersections.length === 0) {
            finalPath += ` L ${p2.X} ${p2.Y}`;
        } else {
            const sign = p2.Y > p1.Y ? 1 : -1;
            
            for (const { pt } of intersections) {
                const jumpStart = pt.Y - (sign * JUMP_RADIUS);
                finalPath += ` L ${pt.X} ${jumpStart}`;
                const jumpEnd = pt.Y + (sign * JUMP_RADIUS);
                finalPath += ` A ${JUMP_RADIUS} ${JUMP_RADIUS} 0 0 1 ${pt.X} ${jumpEnd}`;
            }
            finalPath += ` L ${p2.X} ${p2.Y}`;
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

export const getSmartElbowPath = (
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
  const sAnchorRel = link.SOURCE_ANCHOR || facingAnchors.source;
  const tAnchorRel = link.TARGET_ANCHOR || facingAnchors.target;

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

  return getSmartElbowPath(start, end, startSide, endSide, cps);
};
