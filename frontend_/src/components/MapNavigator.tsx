import { useRef } from 'react';
import type { DragEvent, MouseEvent } from 'react';
import { GripVertical, Grid2X2, Plus } from 'lucide-react';
import type { ProcessMap, ProcessNode } from '../types/processMap';
import { createEditableEdgePath, resolveEdgeNodes } from '../utils/geometry';
import { getMapPaperDimensions } from '../utils/paper';
import { getRoleLayout } from '../utils/roles';

interface MapNavigatorProps { maps: ProcessMap[]; activeMapId: string; onSelectMap: (id: string) => void; onAddMap: () => void; onEditMap: (id: string) => void; onToggleIds: (id: string) => void; onReorder: (from: number, to: number) => void; onContextMenu: (event: MouseEvent, mapId?: string) => void; }

/** Renders the same node geometry used by the main canvas inside a minimap. */
function MiniNode({ node }: { node: ProcessNode }) {
  if (node.type === 'START' || node.type === 'END') return <circle cx={node.x + node.width / 2} cy={node.y + node.height / 2} r={Math.min(node.width, node.height) / 2} fill={node.fill} stroke={node.stroke} strokeWidth="2"/>;
  if (node.type === 'DECISION') return <polygon points={`${node.x + node.width / 2},${node.y} ${node.x + node.width},${node.y + node.height / 2} ${node.x + node.width / 2},${node.y + node.height} ${node.x},${node.y + node.height / 2}`} fill={node.fill} stroke={node.stroke}/>
  return <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={node.type === 'HELP' ? node.height / 2 : 4} fill={node.fill} stroke={node.stroke} strokeWidth="2" strokeDasharray={node.type === 'BUSINESS_AREA' ? '7 4' : undefined}/>;
}

/** Renders a geometrically faithful A4 overview of one process map. */
function MapThumbnail({ map }: { map: ProcessMap }) {
  const { width, height } = getMapPaperDimensions(map);
  const roleHeaderWidth = map.roleHeaderWidth ?? 68;
  const phaseHeaderHeight = map.phaseHeaderHeight ?? 36;
  const roleLayout = getRoleLayout(map.roles, phaseHeaderHeight);
  const maximumRoleLevel = Math.max(0, ...roleLayout.map(({ level }) => level));
  const roleIndent = roleHeaderWidth / (maximumRoleLevel + 1);
  let phaseX = roleHeaderWidth;
  return <svg className="map-thumbnail" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" aria-label={`${map.name} 미니맵`}>
    <rect width={width} height={height} fill="#FFFFFF"/>
    {map.phases.map((phase) => { const x = phaseX; const arrowDepth = Math.min(20, phase.width / 3); phaseX += phase.width; const path = `M ${x} 2 L ${x + phase.width - arrowDepth} 2 L ${x + phase.width} ${phaseHeaderHeight / 2} L ${x + phase.width - arrowDepth} ${phaseHeaderHeight - 2} L ${x} ${phaseHeaderHeight - 2} Z`; return <g key={phase.id}><path d={path} fill={phase.color} stroke="#CBD5E1"/><line x1={x + phase.width} y1={phaseHeaderHeight} x2={x + phase.width} y2={height} stroke="#E2E8F0" strokeWidth="2"/></g>; })}
    {roleLayout.map(({ role, y, totalHeight, level, hasChildren }) => { const headerX = level * roleIndent; const headerWidth = hasChildren ? roleIndent : Math.max(roleIndent, roleHeaderWidth - headerX); return <g key={role.id}><rect x={headerX} y={y} width={headerWidth} height={totalHeight} fill={role.color} stroke="#CBD5E1"/><line x1={roleHeaderWidth} y1={y + totalHeight} x2={width} y2={y + totalHeight} stroke="#E2E8F0" strokeWidth="2"/></g>; })}
    {map.edges.map((edge) => { const pair = resolveEdgeNodes(edge, map.nodes); return pair ? <path key={edge.id} d={createEditableEdgePath(pair.source, pair.target, edge)} fill="none" stroke={edge.color} strokeWidth="4"/> : null; })}
    {map.nodes.map((node) => <MiniNode key={node.id} node={node}/>)}
  </svg>;
}

/** Renders numbered, reorderable process-map cards with exact SVG thumbnails. */
export function MapNavigator({ maps, activeMapId, onSelectMap, onAddMap, onEditMap, onToggleIds, onReorder, onContextMenu }: MapNavigatorProps) {
  const dragIndex = useRef<number | null>(null);

  /** Records the source card for a native drag operation. */
  function handleDragStart(event: DragEvent, index: number): void { dragIndex.current = index; event.dataTransfer.effectAllowed = 'move'; }
  /** Completes a map reorder and therefore recalculates displayed sequence numbers. */
  function handleDrop(event: DragEvent, targetIndex: number): void { event.preventDefault(); if (dragIndex.current !== null && dragIndex.current !== targetIndex) onReorder(dragIndex.current, targetIndex); dragIndex.current = null; }

  return <aside className="navigator-panel" aria-label="Process Map 목록" onContextMenu={(event) => onContextMenu(event)}>
    <div className="navigator-title"><Grid2X2 size={16}/><strong>Process Overview</strong><button type="button" title="프로세스 맵 추가" onClick={onAddMap}><Plus size={16}/></button></div>
    <div className="map-card-list">{maps.map((map, index) => <article key={map.id} className="map-card" data-active={map.id === activeMapId} draggable onDragStart={(event) => handleDragStart(event, index)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, index)} onClick={() => onSelectMap(map.id)} onDoubleClick={(event) => { event.preventDefault(); onEditMap(map.id); }} onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); onContextMenu(event, map.id); }}>
      <div className="map-sequence"><GripVertical size={14}/><span>{String(index + 1).padStart(2, '0')}</span></div><MapThumbnail map={map}/><strong>{map.name}</strong><p>{map.description || 'No description'}</p><label onClick={(event) => event.stopPropagation()}><input type="checkbox" checked={map.hideProcessId ?? false} onChange={() => onToggleIds(map.id)}/> Hide Process ID (Active Mode)</label>
    </article>)}</div>
  </aside>;
}
