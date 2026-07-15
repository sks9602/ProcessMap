import { describe, expect, it } from 'vitest';
import { DEFAULT_PAPER_SIZE, getPaperDimensions, PAPER_SIZES } from './paperSizes';

describe('paper size configuration', () => {
  it('uses landscape A4 as the default Process Map page', () => {
    expect(DEFAULT_PAPER_SIZE).toBe('A4');
    expect(getPaperDimensions()).toEqual(PAPER_SIZES.A4);
    expect(PAPER_SIZES.A4.width).toBeGreaterThan(PAPER_SIZES.A4.height);
  });

  it('provides the requested A and B page sizes', () => {
    expect(Object.keys(PAPER_SIZES)).toEqual(['A4', 'A3', 'B3', 'B4']);
    expect(PAPER_SIZES.A3.width).toBeGreaterThan(PAPER_SIZES.A4.width);
    expect(PAPER_SIZES.B3.width).toBeGreaterThan(PAPER_SIZES.B4.width);
  });
});
