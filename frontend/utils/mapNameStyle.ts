import { LineStyle, type DiagramData, type MapNameStyle } from '../types';

export const DEFAULT_MAP_NAME_STYLE: MapNameStyle = {
  X: 40,
  Y: 4,
  WIDTH: 240,
  HEIGHT: 28,
  FONT_FAMILY: 'ui-sans-serif, system-ui, sans-serif',
  FONT_SIZE: 16,
  FONT_WEIGHT: 'bold',
  FONT_STYLE: 'normal',
  TEXT_COLOR: '#1f2937',
  BACKGROUND_COLOR: '#ffffff',
  BORDER_COLOR: '#d1d5db',
  BORDER_WIDTH: 1,
  BORDER_STYLE: LineStyle.SOLID,
  BORDER_RADIUS: 6,
};

/** Returns a complete style for legacy diagrams that predate the Map Name header. */
export function getMapNameStyle(style?: Partial<MapNameStyle>): MapNameStyle {
  return { ...DEFAULT_MAP_NAME_STYLE, ...style };
}

/** Returns the first content coordinate below the shared Map Name header. */
export function getMapNameContentOffset(style?: Partial<MapNameStyle>): number {
  const value = getMapNameStyle(style);
  return Math.max(0, value.Y) + Math.max(20, value.HEIGHT) + 4;
}

/** Keeps horizontal Map Name dragging on paper and snaps its center to the paper center. */
export function getSnappedMapNameX(
  x: number,
  width: number,
  canvasWidth: number,
  centerThreshold = 10,
): number {
  const maxX = Math.max(0, canvasWidth - width);
  const clampedX = Math.max(0, Math.min(maxX, x));
  const centeredX = maxX / 2;
  return Math.abs(clampedX - centeredX) <= centerThreshold ? centeredX : clampedX;
}

/** Applies one authoritative Map Name style to every page in a project. */
export function applySharedMapNameStyle(diagrams: DiagramData[], source?: Partial<MapNameStyle>): DiagramData[] {
  const selected = source
    ?? [...diagrams]
      .sort((left, right) => String(right.UPDATED_AT ?? '').localeCompare(String(left.UPDATED_AT ?? '')))
      .find(diagram => diagram.MAP_NAME_STYLE)?.MAP_NAME_STYLE;
  const shared = getMapNameStyle(selected);
  return diagrams.map(diagram => ({ ...diagram, MAP_NAME_STYLE: { ...shared } }));
}
