import { describe, expect, it } from 'vitest';
import { applySharedMapNameStyle, getMapNameContentOffset, getMapNameStyle, getSnappedMapNameX } from './mapNameStyle';

describe('shared Process Map Name style', () => {
  it('keeps horizontal dragging on paper and snaps near the paper center', () => {
    expect(getSnappedMapNameX(-20, 240, 1000)).toBe(0);
    expect(getSnappedMapNameX(900, 240, 1000)).toBe(760);
    expect(getSnappedMapNameX(375, 240, 1000)).toBe(380);
    expect(getSnappedMapNameX(360, 240, 1000)).toBe(360);
  });

  it('provides stable geometry for legacy diagrams', () => {
    const style = getMapNameStyle();
    expect(style).toMatchObject({ X: 40, Y: 4, WIDTH: 240, HEIGHT: 28 });
    expect(getMapNameContentOffset(style)).toBe(36);
  });

  it('copies the selected style to every page while preserving page names', () => {
    const diagrams = applySharedMapNameStyle([
      { ID: 'map-1', NAME: 'Main', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: [], PHASES: [] },
      { ID: 'map-2', NAME: 'Review', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: [], PHASES: [] },
    ], { BACKGROUND_COLOR: '#112233', BORDER_RADIUS: 12 });

    expect(diagrams.map(diagram => diagram.NAME)).toEqual(['Main', 'Review']);
    expect(diagrams.every(diagram => diagram.MAP_NAME_STYLE?.BACKGROUND_COLOR === '#112233')).toBe(true);
    expect(diagrams.every(diagram => diagram.MAP_NAME_STYLE?.BORDER_RADIUS === 12)).toBe(true);
  });
});
