import type { ResizeHandle } from '../types';

export interface ResizableRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Resizes one rectangle from an SVG handle. Holding Ctrl keeps its center fixed,
 * matching the symmetric resize behavior used by presentation applications.
 */
export function resizeRectFromHandle(
  rect: ResizableRect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  minWidth: number,
  minHeight: number,
  fromCenter = false,
): ResizableRect {
  let { x, y, width, height } = rect;

  if (handle.includes('e') || handle.includes('w')) {
    const direction = handle.includes('e') ? 1 : -1;
    const requestedWidth = rect.width + direction * dx * (fromCenter ? 2 : 1);
    width = Math.max(minWidth, requestedWidth);
    x = fromCenter
      ? rect.x + (rect.width - width) / 2
      : handle.includes('w') ? rect.x + rect.width - width : rect.x;
  }

  if (handle.includes('s') || handle.includes('n')) {
    const direction = handle.includes('s') ? 1 : -1;
    const requestedHeight = rect.height + direction * dy * (fromCenter ? 2 : 1);
    height = Math.max(minHeight, requestedHeight);
    y = fromCenter
      ? rect.y + (rect.height - height) / 2
      : handle.includes('n') ? rect.y + rect.height - height : rect.y;
  }

  return { x, y, width, height };
}
