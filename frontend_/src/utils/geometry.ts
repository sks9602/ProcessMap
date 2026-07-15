import type { LinkType, Point, ProcessEdge, ProcessNode } from '../types/processMap';

/** Clamps a numeric value to an inclusive range. */
export function clamp(value: number, minimum: number, maximum: number): number { return Math.min(Math.max(value, minimum), maximum); }

/** Returns the visual center of a process node. */
export function getNodeCenter(node: ProcessNode): Point { return { x: node.x + node.width / 2, y: node.y + node.height / 2 }; }

/** Returns the midpoint of the border side facing the target node. */
export function getNodeAnchor(node: ProcessNode, target: ProcessNode): Point {
  const center = getNodeCenter(node);
  const targetCenter = getNodeCenter(target);
  const deltaX = targetCenter.x - center.x;
  const deltaY = targetCenter.y - center.y;
  if (Math.abs(deltaX) >= Math.abs(deltaY)) {
    return { x: deltaX >= 0 ? node.x + node.width : node.x, y: center.y };
  }
  return { x: center.x, y: deltaY >= 0 ? node.y + node.height : node.y };
}

/** Converts a normalized rectangle anchor into an absolute diagram point. */
export function getAbsoluteAnchor(node: ProcessNode, anchor: Point): Point {
  return { x: node.x + node.width * anchor.x, y: node.y + node.height * anchor.y };
}

/** Projects a diagram point onto the nearest side of a node as a normalized anchor. */
export function getNearestPerimeterAnchor(node: ProcessNode, point: Point): Point {
  const relativeX = clamp((point.x - node.x) / Math.max(node.width, 1), 0, 1);
  const relativeY = clamp((point.y - node.y) / Math.max(node.height, 1), 0, 1);
  const distances = [relativeX, 1 - relativeX, relativeY, 1 - relativeY];
  const nearest = distances.indexOf(Math.min(...distances));
  if (nearest === 0) return { x: 0, y: relativeY };
  if (nearest === 1) return { x: 1, y: relativeY };
  if (nearest === 2) return { x: relativeX, y: 0 };
  return { x: relativeX, y: 1 };
}

/** Derives a normalized midpoint anchor facing the target node. */
export function getDefaultRelativeAnchor(node: ProcessNode, target: ProcessNode): Point {
  const absolute = getNodeAnchor(node, target);
  return { x: (absolute.x - node.x) / node.width, y: (absolute.y - node.y) / node.height };
}

/** Returns every point used to render and edit a connector. */
export function getEdgePoints(source: ProcessNode, target: ProcessNode, edge: Pick<ProcessEdge, 'linkType' | 'sourceAnchor' | 'targetAnchor' | 'controlPoints'>): [Point, ...Point[]] {
  const sourceAnchor = edge.sourceAnchor ?? getDefaultRelativeAnchor(source, target);
  const targetAnchor = edge.targetAnchor ?? getDefaultRelativeAnchor(target, source);
  const start = getAbsoluteAnchor(source, sourceAnchor);
  const end = getAbsoluteAnchor(target, targetAnchor);
  if (edge.linkType === 'STRAIGHT') return [start, end];
  if (edge.controlPoints?.length) return [start, ...edge.controlPoints, end];
  if (sourceAnchor.x === 0 || sourceAnchor.x === 1) {
    const middleX = (start.x + end.x) / 2;
    return [start, { x: middleX, y: start.y }, { x: middleX, y: end.y }, end];
  }
  const middleY = (start.y + end.y) / 2;
  return [start, { x: start.x, y: middleY }, { x: end.x, y: middleY }, end];
}

/** Creates either a straight or orthogonal elbow connection path. */
export function createEdgePath(source: ProcessNode, target: ProcessNode, linkType: LinkType = 'ELBOW'): string {
  const points = getEdgePoints(source, target, { linkType });
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

/** Creates an SVG path from the editable geometry stored on one edge. */
export function createEditableEdgePath(source: ProcessNode, target: ProcessNode, edge: ProcessEdge): string {
  return getEdgePoints(source, target, edge).map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

/** Returns the midpoint used for a connection label. */
export function getEdgeLabelPoint(source: ProcessNode, target: ProcessNode): Point {
  const a = getNodeCenter(source); const b = getNodeCenter(target); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 8 };
}

/** Resolves an edge's endpoint nodes. */
export function resolveEdgeNodes(edge: ProcessEdge, nodes: readonly ProcessNode[]): { source: ProcessNode; target: ProcessNode } | null {
  const source = nodes.find((node) => node.id === edge.sourceId);
  const target = nodes.find((node) => node.id === edge.targetId);
  return source && target ? { source, target } : null;
}
