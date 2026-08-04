/** Creates a clean, zoom-independent SVG source without editor-only controls. */
export function serializeSvgForExport(svgElement: SVGSVGElement, width: number, height: number): string {
  const exportSvg = svgElement.cloneNode(true) as SVGSVGElement;
  exportSvg.querySelectorAll('[data-export-exclude="true"]').forEach(element => element.remove());
  exportSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  exportSvg.setAttribute('xmlns:xhtml', 'http://www.w3.org/1999/xhtml');
  exportSvg.setAttribute('width', String(width));
  exportSvg.setAttribute('height', String(height));
  exportSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  exportSvg.removeAttribute('data-zoom-percent');
  const source = new XMLSerializer().serializeToString(exportSvg);
  return source.startsWith('<?xml') ? source : `<?xml version="1.0" standalone="no"?>\r\n${source}`;
}
