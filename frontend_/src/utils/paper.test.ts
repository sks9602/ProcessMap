import { describe, expect, it } from 'vitest';
import { getPaperDimensions } from './paper';

/** Verifies standard paper dimensions used by the SVG editor. */
describe('paper dimensions', function paperDimensionsSuite() {
  /** Confirms A4 landscape dimensions at 96 DPI. */
  it('returns A4 landscape dimensions', function returnsA4Landscape() { expect(getPaperDimensions('A4', 'LANDSCAPE')).toEqual({ width: 1123, height: 794 }); });
  /** Confirms portrait orientation swaps the standard dimensions. */
  it('swaps dimensions for portrait paper', function returnsA3Portrait() { expect(getPaperDimensions('A3', 'PORTRAIT')).toEqual({ width: 1123, height: 1587 }); });
});
