import { describe, expect, it } from 'vitest';
import { serializeSvgForExport } from './svgExport';

describe('serializeSvgForExport', () => {
  it('uses paper dimensions and removes resizers and other editor-only controls', () => {
    document.body.innerHTML = '<svg id="map" data-zoom-percent="150"><rect id="content"/><g data-export-exclude="true"><rect id="resizer"/></g></svg>';
    const source = serializeSvgForExport(document.querySelector('#map') as SVGSVGElement, 1123, 794);

    expect(source).toContain('width="1123"');
    expect(source).toContain('viewBox="0 0 1123 794"');
    expect(source).toContain('id="content"');
    expect(source).not.toContain('resizer');
    expect(source).not.toContain('data-zoom-percent');
  });
});
