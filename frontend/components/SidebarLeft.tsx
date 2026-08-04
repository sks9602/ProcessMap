
import React, { useRef } from 'react';
import { DiagramData, NodeType, NodeData, type ProcessMapLock } from '../types';
import { GripVertical, KeyRound, LayoutDashboard, LockKeyhole, RefreshCw, SquarePlus } from 'lucide-react';
import { getPaperDimensions } from '../paperSizes';

interface SidebarLeftProps {
  diagrams: DiagramData[];
  activeDiagramId: string;
  onSelectDiagram: (id: string) => void;
  onDoubleClickDiagram: (id: string) => void; 
  onReorderDiagrams: (fromIndex: number, toIndex: number) => void;
  onContextMenu: (e: React.MouseEvent, type: 'MINIMAP', id?: string) => void;
  onUpdateDiagram: (id: string, updates: Partial<DiagramData>) => void;
  onAddProcessMap: () => void;
  staleDiagramIds?: ReadonlySet<string>;
  refreshingDiagramIds?: ReadonlySet<string>;
  onRefreshDiagram?: (id: string) => void;
  mapLocks?: Readonly<Record<string, ProcessMapLock>>;
}

/** Builds a one-pixel preview border so solid SVG strokes remain continuous after minimap scaling. */
function getMiniMapBorder(node: NodeData, color: string, fallbackStyle: 'solid' | 'dashed' = 'solid', fallbackWidth = 1): string {
  const borderStyle = node.BORDER_STYLE === 'DOTTED' ? 'dotted' : node.BORDER_STYLE === 'DASHED' ? 'dashed' : node.BORDER_STYLE === 'SOLID' ? 'solid' : fallbackStyle;
  const previewWidth = Math.min(1, node.BORDER_WIDTH ?? fallbackWidth);
  return `${previewWidth}px ${borderStyle} ${color}`;
}

/** Renders numbered, reorderable Process Map previews in the left navigation. */
export const SidebarLeft: React.FC<SidebarLeftProps> = ({ 
  diagrams, 
  activeDiagramId, 
  onSelectDiagram, 
  onDoubleClickDiagram,
  onReorderDiagrams,
  onContextMenu,
  onUpdateDiagram,
  onAddProcessMap,
  staleDiagramIds = new Set(),
  refreshingDiagramIds = new Set(),
  onRefreshDiagram,
  mapLocks = {},
}) => {
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  /** Records the source Page and enables a native move drag operation. */
  const handleDragStart = (event: React.DragEvent<HTMLDivElement>, position: number) => {
    dragItem.current = position;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', diagrams[position].ID);
  };

  /** Records the current Page under the dragged card. */
  const handleDragEnter = (position: number) => {
    dragOverItem.current = position;
  };

  /** Reorders Process Maps once a card drag operation completes. */
  const handleDragEnd = () => {
    if (dragItem.current !== null && dragOverItem.current !== null) {
        onReorderDiagrams(dragItem.current, dragOverItem.current);
    }
    dragItem.current = null;
    dragOverItem.current = null;
  };

  /** Moves a focused Process Map with Alt+Arrow for keyboard-accessible reordering. */
  const handleCardKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, position: number) => {
    if (!event.altKey) return;
    if (event.key === 'ArrowUp' && position > 0) {
      event.preventDefault();
      onReorderDiagrams(position, position - 1);
    } else if (event.key === 'ArrowDown' && position < diagrams.length - 1) {
      event.preventDefault();
      onReorderDiagrams(position, position + 1);
    }
  };

  /** Converts a Process Map node into the compact minimap shape style. */
  const getNodeStyle = (node: NodeData): React.CSSProperties => {
      const style: React.CSSProperties = {
          position: 'absolute',
          boxSizing: 'border-box',
          minWidth: '4px',
          minHeight: '4px'
      };

      // Default fallback colors
      const borderColor = node.BORDER_COLOR || '#374151';
      const bgColor = node.BACKGROUND_COLOR || '#ffffff';

      switch (node.TYPE) {
          case NodeType.DECISION:
              return { 
                  ...style,
                  backgroundColor: node.BACKGROUND_COLOR || '#ffffff',
                  border: getMiniMapBorder(node, node.BORDER_COLOR || '#374151'),
                  clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
              };
          case NodeType.START:
              return { 
                  ...style, 
                  borderRadius: '50%', 
                  backgroundColor: node.BACKGROUND_COLOR || '#ffffff', 
                  border: getMiniMapBorder(node, node.BORDER_COLOR || '#166534')
              };
          case NodeType.END:
              return { 
                  ...style, 
                  borderRadius: '50%', 
                  backgroundColor: node.BACKGROUND_COLOR || '#fee2e2', 
                  border: getMiniMapBorder(node, node.BORDER_COLOR || '#991b1b', 'solid', 2)
              };
          case NodeType.HELP:
              if (node.HELP_VISIBLE) {
                  return { 
                      ...style, 
                      borderRadius: '4px', 
                      backgroundColor: node.BACKGROUND_COLOR || '#eff6ff', 
                      border: getMiniMapBorder(node, node.BORDER_COLOR || '#60a5fa')
                  };
              }
              return { 
                  ...style, 
                  borderRadius: '50%', 
                  backgroundColor: node.BACKGROUND_COLOR || '#dbeafe', 
                  border: getMiniMapBorder(node, node.BORDER_COLOR || '#2563eb')
              };
          case NodeType.GROUP_DIVISION:
              return { 
                  ...style, 
                  backgroundColor: node.BACKGROUND_COLOR || 'transparent', 
                  border: getMiniMapBorder(node, node.BORDER_COLOR || '#9ca3af', 'dashed')
              };
          case NodeType.GROUP_PROCESS:
              return {
                  ...style,
                  borderRadius: '4px',
                  backgroundColor: node.BACKGROUND_COLOR || '#f3f4f6',
                  border: getMiniMapBorder(node, node.BORDER_COLOR || '#374151')
              };
          case NodeType.TEXT_INPUT:
              return {
                  ...style,
                  backgroundColor: node.BACKGROUND_COLOR !== 'transparent' ? (node.BACKGROUND_COLOR || '#ffffff') : 'transparent',
                  border: node.NODE_SHAPE === 'NONE' ? 'none' : getMiniMapBorder(node, node.BORDER_COLOR || '#374151'),
                  borderRadius: node.NODE_SHAPE === 'ROUNDED' ? '8px' : '0px'
              };
          case NodeType.TEXT_OUTPUT:
              return {
                  ...style,
                  backgroundColor: node.BACKGROUND_COLOR || '#ffffff',
                  border: getMiniMapBorder(node, node.BORDER_COLOR || '#374151'),
                  clipPath: 'polygon(0% 0%, 100% 0%, 100% 80%, 50% 100%, 0% 80%)'
              };
          case NodeType.UNIT_PROCESS:
          default:
              return {
                  ...style,
                  borderRadius: '2px',
                  backgroundColor: bgColor,
                  border: getMiniMapBorder(node, borderColor)
              };
      }
  };

  return (
    <div 
      className="w-64 bg-gray-50 border-r border-gray-200 flex flex-col h-full"
      onContextMenu={(e) => onContextMenu(e, 'MINIMAP')}
    >
      <div data-testid="process-overview-header" className="h-10 px-3 border-b border-gray-200 bg-white flex items-center justify-between shrink-0">
        <h2 className="text-sm font-bold text-gray-700 flex items-center min-w-0">
          <LayoutDashboard size={16} className="mr-2 shrink-0" />
          <span className="truncate">Process Overview</span>
          <span className="ml-1 text-xs font-semibold text-gray-500">({diagrams.length})</span>
        </h2>
        <button
          type="button"
          onClick={onAddProcessMap}
          className="ml-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          aria-label="Add Process Map"
          title="Add Process Map"
        >
          <SquarePlus size={17} strokeWidth={2} />
        </button>
      </div>
      
      <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
        {diagrams.map((d, index) => {
          const paper = getPaperDimensions(d.PAPER_SIZE);
          const mapLock = mapLocks[d.ID];
          const ownsMapLock = Boolean(mapLock?.lockToken);
          return (
          <div 
            key={d.ID}
            data-testid={`process-map-card-${d.ID}`}
            draggable
            role="group"
            tabIndex={0}
            onDragStart={(event) => handleDragStart(event, index)}
            onDragEnter={() => handleDragEnter(index)}
            onDragEnd={handleDragEnd}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => onSelectDiagram(d.ID)}
            onDoubleClick={() => onDoubleClickDiagram(d.ID)}
            onKeyDown={(event) => handleCardKeyDown(event, index)}
            onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onContextMenu(e, 'MINIMAP', d.ID);
            }}
            aria-label={`Page ${index + 1}: ${d.NAME}. Alt와 위아래 화살표로 순서 변경`}
            className={`relative p-1.5 rounded border cursor-grab active:cursor-grabbing transition-all ${
              activeDiagramId === d.ID 
              ? 'bg-blue-50 border-blue-400 shadow-sm' 
              : 'bg-white border-gray-200 hover:border-gray-300'
            }`}
          >
            <span
                data-testid={`page-number-${d.ID}`}
                className="absolute top-1 left-1 z-20 px-1.5 py-0.5 rounded bg-slate-700 text-[9px] font-bold tracking-wide text-white shadow-sm pointer-events-none"
            >
                {String(index + 1).padStart(2, '0')}
            </span>
            <div data-testid={`minimap-preview-${d.ID}`} className="h-28 bg-white mb-1 rounded border border-gray-300 shadow-inner relative overflow-hidden pointer-events-none">
                <div className="absolute top-1 right-1 z-10 flex items-center gap-1 pointer-events-auto">
                  {staleDiagramIds.has(d.ID) && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onRefreshDiagram?.(d.ID);
                      }}
                      disabled={refreshingDiagramIds.has(d.ID)}
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-amber-300 bg-amber-50 text-amber-700 shadow-sm hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-wait"
                      aria-label={`${d.NAME} 변경사항 다시 불러오기`}
                      title="변경사항 다시 불러오기"
                    >
                      <RefreshCw size={13} className={refreshingDiagramIds.has(d.ID) ? 'animate-spin' : ''}/>
                    </button>
                  )}
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-gray-200 bg-white/90 text-gray-500 shadow-sm" title="드래그하여 순서 변경" aria-hidden="true">
                      <GripVertical size={14}/>
                  </span>
                </div>
                {d.NODES.filter(n => !n.PARENT_ID).map((n) => (
                    <div 
                        key={n.ID} 
                        data-testid={`minimap-node-${n.ID}`}
                        style={{
                            left: `${(n.X / paper.width) * 100}%`,
                            top: `${(n.Y / paper.height) * 100}%`,
                            width: `${(n.WIDTH / paper.width) * 100}%`,
                            height: `${(n.HEIGHT / paper.height) * 100}%`,
                            ...getNodeStyle(n)
                        }}
                    />
                ))}
            </div>
            <div className="flex min-w-0 items-center gap-1">
              {mapLock && (
                <span
                  data-testid={`process-map-lock-${d.ID}`}
                  className={`shrink-0 ${ownsMapLock ? 'relative inline-flex h-[15px] w-[15px] items-center justify-center text-emerald-600' : 'inline-flex text-amber-600'}`}
                  aria-label={`${d.NAME} locked by ${mapLock.holder.name}`}
                  title={`Locked by ${mapLock.holder.name}`}
                >
                  <LockKeyhole size={13} strokeWidth={2.2} />
                  {ownsMapLock && <KeyRound data-testid={`process-map-lock-key-${d.ID}`} size={7} strokeWidth={2.6} className="absolute -bottom-0.5 -right-0.5 rounded-full bg-white" />}
                </span>
              )}
              <h3 className="truncate text-sm font-semibold leading-tight text-gray-800">{d.NAME}</h3>
            </div>
            <p className="text-xs leading-tight text-gray-500 truncate mb-1" title={d.DESCRIPTION || '설명이 없습니다.'} aria-label={`설명: ${d.DESCRIPTION || '설명이 없습니다.'}`}>{d.DESCRIPTION || '설명이 없습니다.'}</p>
            
            <div className="flex items-center space-x-2 pt-1 border-t border-gray-200" onClick={(e) => e.stopPropagation()}>
                <input 
                    type="checkbox" 
                    id={`hide-pid-${d.ID}`}
                    checked={d.HIDE_PROCESS_IDS || false}
                    onChange={(e) => onUpdateDiagram(d.ID, { HIDE_PROCESS_IDS: e.target.checked })}
                    className="rounded text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor={`hide-pid-${d.ID}`} className="text-xs text-gray-600 select-none cursor-pointer">
                    Hide Process ID (Active Mode)
                </label>
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
};
