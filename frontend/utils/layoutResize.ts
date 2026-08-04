import type { Role } from '../types';

export interface BoundedSegment {
  id: string;
  size: number;
  minimum: number;
}

/** Divides an available paper dimension equally across every segment. */
export function distributeSegmentsEvenly(segments: BoundedSegment[], availableSize: number): Map<string, number> {
  if (segments.length === 0) return new Map();

  const sharedSize = Math.max(
    Math.max(...segments.map(segment => segment.minimum)),
    availableSize / segments.length,
  );
  return new Map(segments.map(segment => [segment.id, sharedSize]));
}

/** Detects whether segment sizes already fill the available paper dimension. */
export function segmentsFillAvailableSize(segments: BoundedSegment[], availableSize: number): boolean {
  const totalSize = segments.reduce((sum, segment) => sum + segment.size, 0);
  return Math.abs(totalSize - availableSize) < 0.5;
}

/** Restricts a numeric value to an inclusive range. */
function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

/** Shrinks segment sizes from the end until their total fits the available paper dimension. */
export function fitBoundedSegments(segments: BoundedSegment[], availableSize: number): Map<string, number> {
  const sizes = new Map(segments.map(segment => [segment.id, Math.max(segment.minimum, segment.size)]));
  let overflow = [...sizes.values()].reduce((sum, size) => sum + size, 0) - availableSize;

  for (let index = segments.length - 1; index >= 0 && overflow > 0; index -= 1) {
    const segment = segments[index];
    const currentSize = sizes.get(segment.id) ?? segment.minimum;
    const reduction = Math.min(overflow, currentSize - segment.minimum);
    sizes.set(segment.id, currentSize - reduction);
    overflow -= reduction;
  }

  return sizes;
}

/**
 * Resizes one boundary while compensating the following segment and keeping the total within paper bounds.
 */
export function resizeBoundedSegments(
  segments: BoundedSegment[],
  targetId: string,
  requestedSize: number,
  availableSize: number,
): Map<string, number> {
  const fittedSizes = fitBoundedSegments(segments, availableSize);
  const normalizedSegments = segments.map(segment => ({ ...segment, size: fittedSizes.get(segment.id) ?? segment.minimum }));
  const targetIndex = normalizedSegments.findIndex(segment => segment.id === targetId);
  if (targetIndex < 0) return fittedSizes;

  const target = normalizedSegments[targetIndex];
  const next = normalizedSegments[targetIndex + 1];
  const otherSize = normalizedSegments.reduce((sum, segment, index) => {
    return index === targetIndex || index === targetIndex + 1 ? sum : sum + segment.size;
  }, 0);

  if (next) {
    const pairMinimum = target.minimum + next.minimum;
    const pairCapacity = Math.max(pairMinimum, availableSize - otherSize);
    const pairSize = Math.min(target.size + next.size, pairCapacity);
    const targetSize = clamp(requestedSize, target.minimum, pairSize - next.minimum);
    fittedSizes.set(target.id, targetSize);
    fittedSizes.set(next.id, pairSize - targetSize);
    return fittedSizes;
  }

  const maximumTargetSize = Math.max(target.minimum, availableSize - otherSize);
  fittedSizes.set(target.id, clamp(requestedSize, target.minimum, maximumTargetSize));
  return fittedSizes;
}

/** Returns leaf roles in the same depth-first order used by the SVG lane layout. */
export function getLeafRolesInDisplayOrder(roles: Role[]): Role[] {
  const leaves: Role[] = [];

  /** Appends child roles recursively while preserving sibling order. */
  function visit(parentId: string | null): void {
    const siblings = roles
      .filter(role => (role.PARENT_ID ?? null) === parentId)
      .sort((left, right) => left.ORDER - right.ORDER);

    siblings.forEach(role => {
      const hasChildren = roles.some(candidate => candidate.PARENT_ID === role.ID);
      if (hasChildren) visit(role.ID);
      else leaves.push(role);
    });
  }

  visit(null);
  return leaves;
}

/** Calculates the role-header width shared by role lanes and the phase starting position. */
export function getRoleHeaderWidth(roles: Role[]): number {
  let maximumLevel = 0;

  roles.forEach(role => {
    let level = 0;
    let parentId = role.PARENT_ID ?? null;
    const visited = new Set<string>();

    while (parentId && !visited.has(parentId)) {
      visited.add(parentId);
      level += 1;
      parentId = roles.find(candidate => candidate.ID === parentId)?.PARENT_ID ?? null;
    }

    maximumLevel = Math.max(maximumLevel, level);
  });

  return (maximumLevel * 20) + 40;
}
