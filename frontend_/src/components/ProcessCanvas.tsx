import { useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import type { InspectorTarget, NodeType, Point, ProcessEdge, ProcessMap, ProcessNode, ToolMode } from '../types/processMap';
import { getMapPaperDimensions } from '../utils/paper';
import { createEditableEdgePath, getEdgeLabelPoint, getEdgePoints, getNearestPerimeterAnchor, resolveEdgeNodes } from '../utils/geometry';
import { getRoleLayout } from '../utils/roles';

const PIXELS_PER_MILLIMETER = 96 / 25.4;

type CanvasTarget = { type: 'CANVAS' | 'NODE' | 'LINK' | 'ROLE' | 'PHASE'; id?: string };

interface ProcessCanvasProps {
  map: ProcessMap;
  tool: ToolMode;
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
  connectionSourceId: string | null;
  zoom: number;
  onAddNode: (type: NodeType, point: Point) => void;
  onMoveNode: (id: string, point: Point) => void;
  onSelectNode: (id: string | null, additive?: boolean) => void;
  onSelectEdge: (id: string) => void;
  onConnectNode: (id: string) => void;
  onInspect: (target: InspectorTarget) => void;
  onUpdateEdge: (id: string, changes: Partial<ProcessEdge>) => void;
  onResizeRole: (id: string, height: number) => void;
  onResizePhase: (id: string, width: number) => void;
  onLayoutChange: (changes: Partial<Pick<ProcessMap, 'roleHeaderWidth' | 'phaseHeaderHeight'>>) => void;
  onContextMenu: (event: MouseEvent, target: CanvasTarget, point: Point) => void;
}

type DragState =
  | { type: 'NODE'; id: string; offsetX: number; offsetY: number }
  | { type: 'ROLE'; id: string; startY: number; initial: number }
  | { type: 'PHASE'; id: string; startX: number; initial: number }
  | { type: 'ROLE_HEADER'; startX: number; initial: number }
  | { type: 'PHASE_HEADER'; startY: number; initial: number }
  | { type: 'EDGE_ANCHOR'; id: string; endpoint: 'source' | 'target' }
  | { type: 'EDGE_SEGMENT'; id: string; startX: number; startY: number; points: Point[]; vertical: boolean };

/** Converts viewport pointer coordinates to stable SVG domain coordinates. */
function toPoint(svg: SVGSVGElement, clientX: number, clientY: number): Point {
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  const matrix = svg.getScreenCTM();
  return matrix ? point.matrixTransform(matrix.inverse()) : { x: clientX, y: clientY };
}

/** Returns the node type represented by a creation tool. */
function nodeTypeFor(tool: ToolMode): NodeType | null {
  return tool.startsWith('CREATE_') ? tool.slice(7) as NodeType : null;
}

/** Returns the SVG dash array for a connection. */
function dashFor(edge: ProcessEdge): string | undefined {
  return edge.lineStyle === 'DOTTED' ? '2 6' : edge.lineStyle === 'DASHED' ? '10 6' : undefined;
}

/** Returns the SVG marker reference for a connection. */
function markerFor(shape: ProcessEdge['endMarker']): string | undefined {
  return shape === 'NONE' ? undefined : `url(#marker-${shape})`;
}

/** Renders a horizontal ruler outside the process-map paper. */
function HorizontalRuler({ width, zoom }: { width: number; zoom: number }) {
  const millimeterCount = Math.floor(width / PIXELS_PER_MILLIMETER);
  return <svg className="horizontal-ruler" width={width * zoom} height="22" viewBox={`0 0 ${width} 22`} aria-hidden="true">
    <rect width={width} height="22" fill="#F8FAFC"/>
    {Array.from({ length: millimeterCount + 1 }, (_, millimeter) => { const x = millimeter * PIXELS_PER_MILLIMETER; const tick = millimeter % 10 === 0 ? 10 : millimeter % 5 === 0 ? 7 : 4; return <g key={millimeter}><line x1={x} y1={22 - tick} x2={x} y2="22"/>{millimeter % 10 === 0 && <text x={x + 3} y="9">{millimeter / 10}</text>}</g>; })}
  </svg>;
}

/** Renders a vertical ruler outside the process-map paper. */
function VerticalRuler({ height, zoom }: { height: number; zoom: number }) {
  const millimeterCount = Math.floor(height / PIXELS_PER_MILLIMETER);
  return <svg className="vertical-ruler" width="22" height={height * zoom} viewBox={`0 0 22 ${height}`} aria-hidden="true">
    <rect width="22" height={height} fill="#F8FAFC"/>
    {Array.from({ length: millimeterCount + 1 }, (_, millimeter) => { const y = millimeter * PIXELS_PER_MILLIMETER; const tick = millimeter % 10 === 0 ? 10 : millimeter % 5 === 0 ? 7 : 4; return <g key={millimeter}><line x1={22 - tick} y1={y} x2="22" y2={y}/>{millimeter % 10 === 0 && <text transform={`translate(9 ${y + 3}) rotate(-90)`}>{millimeter / 10}</text>}</g>; })}
  </svg>;
}

/** Renders the geometric body of one process object. */
function NodeBody({ node }: { node: ProcessNode }) {
  if (node.type === 'START' || node.type === 'END') return <circle cx={node.width / 2} cy={node.height / 2} r={Math.min(node.width, node.height) / 2 - 2} fill={node.fill} stroke={node.stroke} strokeWidth={node.type === 'END' ? 4 : 2}/>;
  if (node.type === 'DECISION') return <polygon points={`${node.width / 2},1 ${node.width - 1},${node.height / 2} ${node.width / 2},${node.height - 1} 1,${node.height / 2}`} fill={node.fill} stroke={node.stroke} strokeWidth="2"/>;
  if (node.type === 'TEXT') return <rect width={node.width} height={node.height} fill="transparent" stroke="transparent"/>;
  if (node.type === 'BUSINESS_AREA') return <rect x="1" y="1" width={node.width - 2} height={node.height - 2} fill={node.fill} stroke={node.stroke} strokeDasharray="7 4" strokeWidth="2"/>;
  if (node.type === 'OUTPUT') return <path d={`M 1 1 H ${node.width - 1} V ${node.height - 10} Q ${node.width * .75} ${node.height + 2} ${node.width / 2} ${node.height - 10} Q ${node.width * .25} ${node.height - 22} 1 ${node.height - 10} Z`} fill={node.fill} stroke={node.stroke} strokeWidth="2"/>;
  return <g><rect x="1" y="1" width={node.width - 2} height={node.height - 2} rx={node.type === 'HELP' ? 18 : 5} fill={node.fill} stroke={node.stroke} strokeWidth="2"/>{node.type === 'GROUP_PROCESS' && <><line x1="8" y1="2" x2="8" y2={node.height - 2} stroke={node.stroke}/><line x1={node.width - 8} y1="2" x2={node.width - 8} y2={node.height - 2} stroke={node.stroke}/></>}</g>;
}

/** Renders the standard-paper SVG editor with external rulers and resize controls. */
export function ProcessCanvas(props: ProcessCanvasProps) {
  const { map, tool, selectedNodeIds, selectedEdgeId, connectionSourceId, zoom, onAddNode, onMoveNode, onSelectNode, onSelectEdge, onConnectNode, onInspect, onUpdateEdge, onResizeRole, onResizePhase, onLayoutChange, onContextMenu } = props;
  const [drag, setDrag] = useState<DragState | null>(null);
  const { width: paperWidth, height: paperHeight } = getMapPaperDimensions(map);
  const roleHeaderWidth = map.roleHeaderWidth ?? 68;
  const phaseHeaderHeight = map.phaseHeaderHeight ?? 36;
  const showRulers = map.showRulers ?? true;
  const contentWidth = paperWidth - roleHeaderWidth;
  const contentHeight = paperHeight - phaseHeaderHeight;

  /** Starts selection, connection, or node dragging. */
  function handleNodeDown(event: PointerEvent<SVGGElement>, node: ProcessNode): void {
    event.stopPropagation();
    if (tool.startsWith('CONNECT')) { onConnectNode(node.id); return; }
    onSelectNode(node.id, event.ctrlKey || event.metaKey);
    if (tool !== 'SELECT') return;
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const point = toPoint(svg, event.clientX, event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ type: 'NODE', id: node.id, offsetX: point.x - node.x, offsetY: point.y - node.y });
  }

  /** Updates the active drag operation in SVG domain coordinates. */
  function handleMove(event: PointerEvent<SVGSVGElement>): void {
    if (!drag) return;
    const point = toPoint(event.currentTarget, event.clientX, event.clientY);
    if (drag.type === 'NODE') {
      const node = map.nodes.find((item) => item.id === drag.id);
      if (node) onMoveNode(drag.id, { x: Math.min(paperWidth - node.width, Math.max(roleHeaderWidth, point.x - drag.offsetX)), y: Math.min(paperHeight - node.height, Math.max(phaseHeaderHeight, point.y - drag.offsetY)) });
      return;
    }
    if (drag.type === 'ROLE') { onResizeRole(drag.id, Math.max(60, drag.initial + point.y - drag.startY)); return; }
    if (drag.type === 'PHASE') { onResizePhase(drag.id, Math.max(80, drag.initial + point.x - drag.startX)); return; }
    if (drag.type === 'ROLE_HEADER') { onLayoutChange({ roleHeaderWidth: Math.max(48, Math.min(220, drag.initial + point.x - drag.startX)) }); return; }
    if (drag.type === 'PHASE_HEADER') { onLayoutChange({ phaseHeaderHeight: Math.max(30, Math.min(120, drag.initial + point.y - drag.startY)) }); return; }
    const edge = map.edges.find((item) => item.id === drag.id);
    if (!edge) return;
    if (drag.type === 'EDGE_ANCHOR') {
      const nodeId = drag.endpoint === 'source' ? edge.sourceId : edge.targetId;
      const node = map.nodes.find((item) => item.id === nodeId);
      if (node) onUpdateEdge(edge.id, drag.endpoint === 'source' ? { sourceAnchor: getNearestPerimeterAnchor(node, point) } : { targetAnchor: getNearestPerimeterAnchor(node, point) });
      return;
    }
    const dx = point.x - drag.startX;
    const dy = point.y - drag.startY;
    onUpdateEdge(edge.id, { controlPoints: drag.points.map((item) => ({ x: drag.vertical ? item.x + dx : item.x, y: drag.vertical ? item.y : item.y + dy })) });
  }

  /** Creates an object or clears selection on the drawing background. */
  function handleBackground(event: PointerEvent<SVGRectElement>): void {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const type = nodeTypeFor(tool);
    if (type) onAddNode(type, toPoint(svg, event.clientX, event.clientY)); else onSelectNode(null);
  }

  /** Opens the property inspector for a double-clicked item. */
  function inspect(event: MouseEvent, target: InspectorTarget): void { event.stopPropagation(); onInspect(target); }

  /** Opens the contextual menu at a diagram coordinate. */
  function context(event: MouseEvent, target: CanvasTarget): void {
    event.preventDefault(); event.stopPropagation();
    const element = event.currentTarget as SVGGraphicsElement;
    const svg = element instanceof SVGSVGElement ? element : element.ownerSVGElement;
    onContextMenu(event, target, svg ? toPoint(svg, event.clientX, event.clientY) : { x: 0, y: 0 });
  }

  const roleLayout = getRoleLayout(map.roles, phaseHeaderHeight);
  const maximumRoleLevel = roleLayout.reduce((maximum, item) => Math.max(maximum, item.level), 0);
  const roleIndent = maximumRoleLevel ? Math.max(20, Math.min(32, roleHeaderWidth / (maximumRoleLevel + 1))) : roleHeaderWidth;
  let phaseX = roleHeaderWidth;
  return <section className="canvas-shell">
    <div className="canvas-tab">⌂ {map.name}<span>{map.paperSize ?? 'A4'} {map.paperOrientation ?? 'LANDSCAPE'} · {Math.round(zoom * 100)}%</span></div>
    <div className="canvas-scroll"><div className="paper-stage" data-rulers={showRulers}>
      {showRulers && <><div className="ruler-corner"/><div className="horizontal-ruler-wrap"><HorizontalRuler width={paperWidth} zoom={zoom}/></div><div className="vertical-ruler-wrap"><VerticalRuler height={paperHeight} zoom={zoom}/></div></>}
      <svg id="process-map-svg" className="process-canvas paper-page" width={paperWidth * zoom} height={paperHeight * zoom} viewBox={`0 0 ${paperWidth} ${paperHeight}`} onPointerMove={handleMove} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)} onContextMenu={(event) => context(event, { type: 'CANVAS' })}>
        <defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="#F1F5F9"/></pattern><marker id="marker-ARROW" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8" fill="none" stroke="context-stroke"/></marker><marker id="marker-TRIANGLE_FILLED" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0 0 L9 4.5 L0 9 Z" fill="context-stroke"/></marker><marker id="marker-TRIANGLE_EMPTY" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0 0 L9 4.5 L0 9 Z" fill="white" stroke="context-stroke"/></marker><marker id="marker-CIRCLE" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><circle cx="4.5" cy="4.5" r="3" fill="context-stroke"/></marker></defs>
        <rect width={paperWidth} height={paperHeight} fill="#FFF"/><rect x={roleHeaderWidth} y={phaseHeaderHeight} width={contentWidth} height={contentHeight} fill="url(#grid)" onPointerDown={handleBackground}/>
        {map.phases.map((phase) => { const x = phaseX; const arrowDepth = Math.min(20, phase.width / 3); phaseX += phase.width; const path = `M ${x} 2 L ${x + phase.width - arrowDepth} 2 L ${x + phase.width} ${phaseHeaderHeight / 2} L ${x + phase.width - arrowDepth} ${phaseHeaderHeight - 2} L ${x} ${phaseHeaderHeight - 2} Z`; const resizing = drag?.type === 'PHASE' && drag.id === phase.id; return <g key={phase.id} onDoubleClick={(event) => inspect(event, { kind: 'PHASE', id: phase.id })} onContextMenu={(event) => context(event, { type: 'PHASE', id: phase.id })}><path d={path} fill={phase.color} stroke="#CBD5E1"/><text x={x + (phase.width - arrowDepth) / 2} y={phaseHeaderHeight / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="600">{phase.name}</text><line x1={x + phase.width} y1={phaseHeaderHeight} x2={x + phase.width} y2={paperHeight} stroke="#E2E8F0"/><g className="phase-resize-control" data-resizing={resizing} onPointerDown={(event) => { event.stopPropagation(); const svg = event.currentTarget.ownerSVGElement; if (svg) setDrag({ type: 'PHASE', id: phase.id, startX: toPoint(svg, event.clientX, event.clientY).x, initial: phase.width }); }}><rect className="resize-hit" x={x + phase.width - 8} width="16" height={phaseHeaderHeight}/><rect className="phase-resize-indicator" x={x + phase.width - 4} y={phaseHeaderHeight / 2 - 10} width="8" height="20" rx="4"/></g></g>; })}
        {roleLayout.map(({ role, y, totalHeight, level, hasChildren }) => { const headerX = level * roleIndent; const headerWidth = hasChildren ? roleIndent : Math.max(roleIndent, roleHeaderWidth - headerX); const resizing = drag?.type === 'ROLE' && drag.id === role.id; return <g key={role.id} onDoubleClick={(event) => inspect(event, { kind: 'ROLE', id: role.id })} onContextMenu={(event) => context(event, { type: 'ROLE', id: role.id })}><rect x={roleHeaderWidth} y={y} width={contentWidth} height={totalHeight} fill="none" stroke="#E2E8F0"/><rect x={headerX} y={y} width={headerWidth} height={totalHeight} fill={role.color} stroke="#CBD5E1"/><text transform={`translate(${headerX + headerWidth / 2} ${y + totalHeight / 2}) rotate(90)`} textAnchor="middle" fontSize="12" fontWeight="600">{role.name}</text>{!hasChildren && <g className="role-resize-control" data-resizing={resizing} onPointerDown={(event) => { event.stopPropagation(); const svg = event.currentTarget.ownerSVGElement; if (svg) setDrag({ type: 'ROLE', id: role.id, startY: toPoint(svg, event.clientX, event.clientY).y, initial: role.height }); }}><rect className="resize-hit" y={y + totalHeight - 6} width={roleHeaderWidth} height="12"/><rect className="role-resize-indicator" x={headerX + headerWidth / 2 - 12} y={y + totalHeight - 4} width="24" height="8" rx="4"/></g>}</g>; })}
        <rect className="role-header-resizer" x={roleHeaderWidth - 5} width="10" height={paperHeight} onPointerDown={(event) => { event.stopPropagation(); const svg = event.currentTarget.ownerSVGElement; if (svg) setDrag({ type: 'ROLE_HEADER', startX: toPoint(svg, event.clientX, event.clientY).x, initial: roleHeaderWidth }); }}/>
        <rect className="phase-header-resizer" y={phaseHeaderHeight - 5} width={paperWidth} height="10" onPointerDown={(event) => { event.stopPropagation(); const svg = event.currentTarget.ownerSVGElement; if (svg) setDrag({ type: 'PHASE_HEADER', startY: toPoint(svg, event.clientX, event.clientY).y, initial: phaseHeaderHeight }); }}/>
        {map.edges.map((edge) => { const pair = resolveEdgeNodes(edge, map.nodes); if (!pair) return null; const points = getEdgePoints(pair.source, pair.target, edge); const label = getEdgeLabelPoint(pair.source, pair.target); const selected = edge.id === selectedEdgeId; const inner = points.slice(1, -1); const middleA = points[1]; const middleB = points[2]; const vertical = Boolean(middleA && middleB && Math.abs(middleA.x - middleB.x) < Math.abs(middleA.y - middleB.y)); return <g key={edge.id} onPointerDown={(event) => { event.stopPropagation(); onSelectEdge(edge.id); }} onDoubleClick={(event) => inspect(event, { kind: 'EDGE', id: edge.id })} onContextMenu={(event) => context(event, { type: 'LINK', id: edge.id })}><path className="edge-hit-area" d={createEditableEdgePath(pair.source, pair.target, edge)}/><path className="edge-line" d={createEditableEdgePath(pair.source, pair.target, edge)} stroke={selected ? '#2563EB' : edge.color} strokeDasharray={dashFor(edge)} markerEnd={markerFor(edge.endMarker)}/>{edge.label && <text x={label.x} y={label.y} className="edge-label">{edge.label}</text>}{selected && <><circle className="anchor-handle" cx={points[0].x} cy={points[0].y} r="5" onPointerDown={(event) => { event.stopPropagation(); setDrag({ type: 'EDGE_ANCHOR', id: edge.id, endpoint: 'source' }); }}/><circle className="anchor-handle" cx={points.at(-1)!.x} cy={points.at(-1)!.y} r="5" onPointerDown={(event) => { event.stopPropagation(); setDrag({ type: 'EDGE_ANCHOR', id: edge.id, endpoint: 'target' }); }}/>{edge.linkType === 'ELBOW' && middleA && middleB && <circle className="segment-handle" cx={(middleA.x + middleB.x) / 2} cy={(middleA.y + middleB.y) / 2} r="5" onPointerDown={(event) => { event.stopPropagation(); const svg = event.currentTarget.ownerSVGElement; if (svg) { const start = toPoint(svg, event.clientX, event.clientY); setDrag({ type: 'EDGE_SEGMENT', id: edge.id, startX: start.x, startY: start.y, points: inner, vertical }); } }}/>}</>}</g>; })}
        {map.nodes.map((node) => <g key={node.id} transform={`translate(${node.x} ${node.y})`} className="node-glyph" data-selected={selectedNodeIds.includes(node.id)} data-source={connectionSourceId === node.id} onPointerDown={(event) => handleNodeDown(event, node)} onDoubleClick={(event) => inspect(event, { kind: 'NODE', id: node.id })} onContextMenu={(event) => context(event, { type: 'NODE', id: node.id })}><NodeBody node={node}/>{selectedNodeIds.includes(node.id) && <rect className="selection-outline" x="-5" y="-5" width={node.width + 10} height={node.height + 10}/>}<text x={node.width / 2} y={node.height / 2 + 4} textAnchor="middle" fontSize="12" fill={node.textColor}>{map.hideProcessId || !node.processId ? node.label : `${node.processId}  ${node.label}`}</text></g>)}
      </svg>
    </div></div>
  </section>;
}
