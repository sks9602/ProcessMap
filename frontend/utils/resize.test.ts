import { describe, expect, it } from 'vitest';
import { resizeRectFromHandle } from './resize';

describe('resizeRectFromHandle', () => {
  const rect = { x: 100, y: 80, width: 120, height: 60 };

  it('resizes from one edge while keeping the opposite edge fixed', () => {
    expect(resizeRectFromHandle(rect, 'w', -20, 0, 20, 20))
      .toEqual({ x: 80, y: 80, width: 140, height: 60 });
    expect(resizeRectFromHandle(rect, 'se', 20, 10, 20, 20))
      .toEqual({ x: 100, y: 80, width: 140, height: 70 });
  });

  it('keeps the center fixed and expands equally on opposite sides with Ctrl', () => {
    expect(resizeRectFromHandle(rect, 'e', 20, 0, 20, 20, true))
      .toEqual({ x: 80, y: 80, width: 160, height: 60 });
    expect(resizeRectFromHandle(rect, 'nw', -10, -5, 20, 20, true))
      .toEqual({ x: 90, y: 75, width: 140, height: 70 });
  });

  it('preserves the original center when minimum dimensions are reached', () => {
    expect(resizeRectFromHandle(rect, 'se', -100, -100, 40, 30, true))
      .toEqual({ x: 140, y: 95, width: 40, height: 30 });
  });
});
