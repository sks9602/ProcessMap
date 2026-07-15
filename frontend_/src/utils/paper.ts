import type { PaperOrientation, PaperSize, ProcessMap } from '../types/processMap';

const LANDSCAPE_DIMENSIONS: Record<PaperSize, { width: number; height: number }> = {
  A4: { width: 1123, height: 794 },
  A3: { width: 1587, height: 1123 },
  A2: { width: 2245, height: 1587 },
};

/** Returns pixel dimensions for a standard ISO paper at 96 DPI. */
export function getPaperDimensions(size: PaperSize = 'A4', orientation: PaperOrientation = 'LANDSCAPE'): { width: number; height: number } {
  const dimensions = LANDSCAPE_DIMENSIONS[size];
  return orientation === 'LANDSCAPE' ? dimensions : { width: dimensions.height, height: dimensions.width };
}

/** Resolves paper dimensions from a process map with backward-compatible defaults. */
export function getMapPaperDimensions(map: Pick<ProcessMap, 'paperSize' | 'paperOrientation'>): { width: number; height: number } {
  return getPaperDimensions(map.paperSize ?? 'A4', map.paperOrientation ?? 'LANDSCAPE');
}
