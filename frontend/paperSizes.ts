import type { PaperSize } from './types';

export interface PaperDimensions {
  width: number;
  height: number;
  label: string;
}

/** Standard landscape paper sizes converted from millimeters at 96 CSS pixels per inch. */
export const PAPER_SIZES: Record<PaperSize, PaperDimensions> = {
  A4: { width: 1123, height: 794, label: 'A4 (297 × 210 mm)' },
  A3: { width: 1587, height: 1123, label: 'A3 (420 × 297 mm)' },
  B3: { width: 1890, height: 1335, label: 'B3 (500 × 353 mm)' },
  B4: { width: 1335, height: 945, label: 'B4 (353 × 250 mm)' },
};

export const DEFAULT_PAPER_SIZE: PaperSize = 'A4';

/** Returns dimensions for a page while safely falling back for older imported maps. */
export function getPaperDimensions(paperSize?: PaperSize): PaperDimensions {
  return PAPER_SIZES[paperSize ?? DEFAULT_PAPER_SIZE] ?? PAPER_SIZES[DEFAULT_PAPER_SIZE];
}
