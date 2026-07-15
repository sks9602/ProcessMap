
import React, { useRef } from 'react';
import { DiagramData, NodeType, NodeData } from '../types';
import { LayoutDashboard } from 'lucide-react';

interface SidebarLeftProps {
  diagrams: DiagramData[];
  activeDiagramId: string;
  onSelectDiagram: (id: string) => void;
  onDoubleClickDiagram: (id: string) => void; 
  onReorderDiagrams: (fromIndex: number, toIndex: number) => void;
  onContextMenu: (e: React.MouseEvent, type: 'MINIMAP', id?: string) => void;
  onUpdateDiagram: (id: string, updates: Partial<DiagramData>) => void;
}

export const SidebarLeft: React.FC<SidebarLeftProps> = ({ 
  diagrams, 
  activeDiagramId, 
  onSelectDiagram, 
  onDoubleClickDiagram,
  onReorderDiagrams,
  onContextMenu,
  onUpdateDiagram
}) => {
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);
  const CANVAS_SIZE = 3000;

  const handleDragStart = (position: number) => {
    dragItem.current = position;
  };

  const handleDragEnter = (position: number) => {
    dragOverItem.current = position;
  };

  const handleDragEnd = () => {
    if (dragItem.current !== null && dragOverItem.current !== null) {
        onReorderDiagrams(dragItem.current, dragOverItem.current);
    }
    dragItem.current = null;
    dragOverItem.current = null;
  };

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
                  clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
              };
          case NodeType.START:
              return { 
                  ...style, 
                  borderRadius: '50%', 
                  backgroundColor: node.BACKGROUND_COLOR || '#ffffff', 
                  border: `1px solid ${node.BORDER_COLOR || '#166534'}` 
              };
          case NodeType.END:
              return { 
                  ...style, 
                  borderRadius: '50%', 
                  backgroundColor: node.BACKGROUND_COLOR || '#fee2e2', 
                  border: `2px solid ${node.BORDER_COLOR || '#991b1b'}` 
              };
          case NodeType.HELP:
              if (node.HELP_VISIBLE) {
                  return { 
                      ...style, 
                      borderRadius: '4px', 
                      backgroundColor: node.BACKGROUND_COLOR || '#eff6ff', 
                      border: `1px solid ${node.BORDER_COLOR || '#60a5fa'}` 
                  };
              }
              return { 
                  ...style, 
                  borderRadius: '50%', 
                  backgroundColor: node.BACKGROUND_COLOR || '#dbeafe', 
                  border: `1px solid ${node.BORDER_COLOR || '#2563eb'}` 
              };
          case NodeType.GROUP_DIVISION:
              return { 
                  ...style, 
                  backgroundColor: node.BACKGROUND_COLOR || 'transparent', 
                  border: `1px dashed ${node.BORDER_COLOR || '#9ca3af'}`
              };
          case NodeType.GROUP_PROCESS:
              return {
                  ...style,
                  borderRadius: '4px',
                  backgroundColor: node.BACKGROUND_COLOR || '#f3f4f6',
                  border: `1px solid ${node.BORDER_COLOR || '#374151'}`
              };
          case NodeType.TEXT_INPUT:
              return {
                  ...style,
                  backgroundColor: node.BACKGROUND_COLOR !== 'transparent' ? (node.BACKGROUND_COLOR || '#ffffff') : 'transparent',
                  border: node.NODE_SHAPE === 'NONE' ? 'none' : `1px solid ${node.BORDER_COLOR || '#374151'}`,
                  borderRadius: node.NODE_SHAPE === 'ROUNDED' ? '8px' : '0px'
              };
          case NodeType.TEXT_OUTPUT:
              return {
                  ...style,
                  backgroundColor: node.BACKGROUND_COLOR || '#ffffff',
                  clipPath: 'polygon(0% 0%, 100% 0%, 100% 80%, 50% 100%, 0% 80%)'
              };
          case NodeType.UNIT_PROCESS:
          default:
              return {
                  ...style,
                  borderRadius: '2px',
                  backgroundColor: bgColor,
                  border: `1px solid ${borderColor}`
              };
      }
  };

  return (
    <div 
      className="w-64 bg-gray-50 border-r border-gray-200 flex flex-col h-full"
      onContextMenu={(e) => onContextMenu(e, 'MINIMAP')}
    >
      <div className="p-4 border-b border-gray-200 bg-white">
        <h2 className="text-sm font-bold text-gray-700 flex items-center">
          <LayoutDashboard size={16} className="mr-2" />
          Process Overview
        </h2>
      </div>
      
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {diagrams.map((d, index) => (
          <div 
            key={d.ID}
            draggable
            onDragStart={() => handleDragStart(index)}
            onDragEnter={() => handleDragEnter(index)}
            onDragEnd={handleDragEnd}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => onSelectDiagram(d.ID)}
            onDoubleClick={() => onDoubleClickDiagram(d.ID)}
            onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onContextMenu(e, 'MINIMAP', d.ID);
            }}
            className={`p-3 rounded border cursor-pointer transition-all ${
              activeDiagramId === d.ID 
              ? 'bg-blue-50 border-blue-400 shadow-sm' 
              : 'bg-white border-gray-200 hover:border-gray-300'
            }`}
          >
            <div className="h-40 bg-white mb-2 rounded border border-gray-300 shadow-inner relative overflow-hidden pointer-events-none">
                {d.NODES.filter(n => !n.PARENT_ID).map((n, i) => (
                    <div 
                        key={i} 
                        style={{
                            left: `${(n.X / CANVAS_SIZE) * 100}%`,
                            top: `${(n.Y / CANVAS_SIZE) * 100}%`,
                            width: `${(n.WIDTH / CANVAS_SIZE) * 100}%`,
                            height: `${(n.HEIGHT / CANVAS_SIZE) * 100}%`,
                            ...getNodeStyle(n)
                        }}
                    />
                ))}
            </div>
            <h3 className="text-sm font-semibold text-gray-800 truncate">{d.NAME}</h3>
            <p className="text-xs text-gray-500 truncate mb-2">{d.DESCRIPTION || 'No description'}</p>
            
            <div className="flex items-center space-x-2 pt-2 border-t border-gray-200" onClick={(e) => e.stopPropagation()}>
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
        ))}
      </div>
    </div>
  );
};
