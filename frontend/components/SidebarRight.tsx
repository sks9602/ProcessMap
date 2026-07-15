
import React, { useState, useMemo } from 'react';
import { ChevronRight, Trash2, Search, Filter, ArrowUpDown } from 'lucide-react';
import { NodeData, LinkData, NodeType, DiagramData, Role, Phase } from '../types';
import { ColorPicker } from './ColorPicker';

interface SidebarRightProps {
  selectedNode: NodeData | null;
  selectedLink: LinkData | null;
  selectedPhase: Phase | null;
  selectedRole: Role | null;
  activeDiagram: DiagramData; 
  isOpen: boolean;
  onClose: () => void;
  onUpdateNode: (id: string, updates: Partial<NodeData>) => void;
  onUpdateLink: (id: string, updates: Partial<LinkData>) => void;
  onUpdatePhase: (id: string, updates: Partial<Phase>) => void;
  onUpdateRole: (id: string, updates: Partial<Role>) => void;
  onUpdateDiagram: (updates: Partial<DiagramData>) => void;
  onDelete: () => void;
  
  isObjectListMode?: boolean;
  allProjectNodes?: NodeData[];
}

export const SidebarRight: React.FC<SidebarRightProps> = ({
  selectedNode,
  selectedLink,
  selectedPhase,
  selectedRole,
  activeDiagram,
  isOpen,
  onClose,
  onUpdateNode,
  onUpdateLink,
  onUpdatePhase,
  onUpdateRole,
  onUpdateDiagram,
  onDelete,
  isObjectListMode = false,
  allProjectNodes = []
}) => {
  
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<NodeType | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');

  const getNodeDefaults = (type: NodeType) => {
      switch(type) {
          case NodeType.DECISION: return { fill: '#ffffff', stroke: '#374151', text: '#1f2937' };
          case NodeType.GROUP_PROCESS: return { fill: '#f3f4f6', stroke: '#374151', text: '#1f2937' };
          case NodeType.GROUP_DIVISION: return { fill: 'transparent', stroke: '#9ca3af', text: '#1f2937' };
          case NodeType.HELP: return { fill: '#eff6ff', stroke: '#60a5fa', text: '#1e40af' };
          case NodeType.START: return { fill: '#ffffff', stroke: '#166534', text: '#1f2937' };
          case NodeType.END: return { fill: '#fee2e2', stroke: '#991b1b', text: '#1f2937' };
          case NodeType.TEXT_INPUT: return { fill: 'transparent', stroke: 'transparent', text: '#1f2937' };
          case NodeType.TEXT_OUTPUT: return { fill: '#ffffff', stroke: '#374151', text: '#1f2937' };
          default: return { fill: '#ffffff', stroke: '#374151', text: '#1f2937' };
      }
  };

  const getRoleDefaults = () => ({ fill: '#f3f4f6', text: '#4b5563' });

  const filteredNodes = useMemo(() => {
      if (!allProjectNodes) return [];
      
      let nodes = allProjectNodes.filter(n => {
          const matchType = filterType === 'ALL' || n.TYPE === filterType;
          const matchSearch = n.LABEL.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              (n.PROCESS_ID && n.PROCESS_ID.toLowerCase().includes(searchTerm.toLowerCase()));
          return matchType && matchSearch;
      });
      
      nodes.sort((a, b) => {
          const labelA = a.LABEL.toLowerCase();
          const labelB = b.LABEL.toLowerCase();
          if (sortOrder === 'ASC') return labelA.localeCompare(labelB);
          return labelB.localeCompare(labelA);
      });

      return nodes;
  }, [allProjectNodes, searchTerm, filterType, sortOrder]);

  const handleDragStart = (e: React.DragEvent, node: NodeData) => {
      e.dataTransfer.setData('application/react-flow-node', JSON.stringify(node));
      e.dataTransfer.effectAllowed = 'copy';
  };

  const renderObjectList = () => (
      <div className="flex flex-col h-full">
          <div className="flex items-center justify-between border-b pb-2 mb-2">
            <h3 className="font-semibold text-gray-700">Project Process Objects</h3>
            <span className="text-xs bg-gray-100 px-2 py-0.5 rounded-full text-gray-500">{filteredNodes.length}</span>
          </div>
          
          <div className="space-y-2 mb-4">
              <div className="relative">
                  <Search size={14} className="absolute left-2 top-1.5 text-gray-400" />
                  <input 
                    type="text" 
                    placeholder="Search name or ID..." 
                    className="w-full pl-7 pr-2 py-1 text-sm border rounded focus:ring-2 focus:ring-blue-500 outline-none"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
              </div>
              
              <div className="flex space-x-2">
                  <div className="relative flex-1">
                      <select 
                        className="w-full text-xs border rounded px-1 py-1 appearance-none bg-white pr-4 outline-none"
                        value={filterType}
                        onChange={(e) => setFilterType(e.target.value as NodeType | 'ALL')}
                      >
                          <option value="ALL">All Types</option>
                          <option value={NodeType.UNIT_PROCESS}>Unit Process</option>
                          <option value={NodeType.GROUP_PROCESS}>Group</option>
                          <option value={NodeType.GROUP_DIVISION}>Division</option>
                      </select>
                      <Filter size={10} className="absolute right-1 top-1.5 text-gray-400 pointer-events-none" />
                  </div>
                  <button 
                    onClick={() => setSortOrder(prev => prev === 'ASC' ? 'DESC' : 'ASC')}
                    className="border rounded px-2 py-1 hover:bg-gray-50"
                    title="Sort Order"
                  >
                      <ArrowUpDown size={12} className={sortOrder === 'DESC' ? 'transform rotate-180' : ''} />
                  </button>
              </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pb-4">
              {filteredNodes.length === 0 ? (
                  <div className="text-center py-8 text-gray-400 text-xs italic">
                      No matching objects found.
                  </div>
              ) : (
                  filteredNodes.map(node => (
                      <div 
                        key={node.ID} 
                        draggable
                        onDragStart={(e) => handleDragStart(e, node)}
                        className="border rounded p-2 bg-white hover:border-blue-400 hover:shadow-sm cursor-grab active:cursor-grabbing group transition-all"
                      >
                          <div className="flex items-center justify-between mb-1">
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  node.TYPE === NodeType.UNIT_PROCESS ? 'bg-blue-100 text-blue-700' :
                                  node.TYPE === NodeType.GROUP_PROCESS ? 'bg-green-100 text-green-700' :
                                  'bg-purple-100 text-purple-700'
                              }`}>
                                  {node.TYPE === NodeType.UNIT_PROCESS ? 'Unit' : 
                                   node.TYPE === NodeType.GROUP_PROCESS ? 'Group' : 'Division'}
                              </span>
                              {node.PROCESS_ID && (
                                  <span className="text-[10px] text-gray-400 font-mono">{node.PROCESS_ID}</span>
                              )}
                          </div>
                          <div className="text-sm font-medium text-gray-800 line-clamp-2">
                              {node.LABEL}
                          </div>
                          <div className="mt-1 text-[10px] text-gray-400 flex justify-end">
                              Drag to Map
                          </div>
                      </div>
                  ))
              )}
          </div>
      </div>
  );

  const renderMapForm = () => (
    <div className="space-y-4">
        <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-semibold text-gray-700">Process Map Details</h3>
            <button onClick={onDelete} className="text-red-500 hover:text-red-700 p-1" title="Delete Map">
                <Trash2 size={16} />
            </button>
        </div>
        <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Map Name</label>
            <input
            type="text"
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            value={activeDiagram.NAME}
            onChange={(e) => onUpdateDiagram({ NAME: e.target.value })}
            />
        </div>
        <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Description</label>
            <textarea
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-24 resize-none"
            value={activeDiagram.DESCRIPTION}
            onChange={(e) => onUpdateDiagram({ DESCRIPTION: e.target.value })}
            />
        </div>
    </div>
  );

  const renderGeometry = (x: number, y: number, w: number, h: number, onChange: (updates: any) => void) => (
      <div className="grid grid-cols-2 gap-2 p-2 bg-gray-50 rounded border border-gray-200 mt-4">
          <h4 className="col-span-2 text-xs font-bold text-gray-500">Geometry</h4>
          <div>
              <label className="text-[10px] text-gray-400">X</label>
              <input type="number" value={Math.round(x)} onChange={e => onChange({ X: Number(e.target.value) })} className="w-full text-xs border rounded px-1" />
          </div>
          <div>
              <label className="text-[10px] text-gray-400">Y</label>
              <input type="number" value={Math.round(y)} onChange={e => onChange({ Y: Number(e.target.value) })} className="w-full text-xs border rounded px-1" />
          </div>
          <div>
              <label className="text-[10px] text-gray-400">W</label>
              <input type="number" value={Math.round(w)} onChange={e => onChange({ WIDTH: Number(e.target.value) })} className="w-full text-xs border rounded px-1" />
          </div>
          <div>
              <label className="text-[10px] text-gray-400">H</label>
              <input type="number" value={Math.round(h)} onChange={e => onChange({ HEIGHT: Number(e.target.value) })} className="w-full text-xs border rounded px-1" />
          </div>
      </div>
  );

  const renderRoleForm = (role: Role) => {
      const defaults = getRoleDefaults();
      return (
        <div className="space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
                <h3 className="font-semibold text-gray-700">Actor (Role) Details</h3>
                <button onClick={onDelete} className="text-red-500 hover:text-red-700 p-1" title="Delete Actor">
                    <Trash2 size={16} />
                </button>
            </div>

            <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Name</label>
                <input
                    type="text"
                    className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    value={role.NAME}
                    onChange={(e) => onUpdateRole(role.ID, { NAME: e.target.value })}
                />
            </div>

            <div>
                 <h4 className="font-semibold text-gray-700 text-xs mb-2">Style</h4>
                 <div className="space-y-2">
                     <ColorPicker label="Background Color" color={role.COLOR || defaults.fill} onChange={c => onUpdateRole(role.ID, { COLOR: c })} />
                     <ColorPicker label="Text Color" color={role.TEXT_COLOR || defaults.text} onChange={c => onUpdateRole(role.ID, { TEXT_COLOR: c })} />
                 </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-2 bg-gray-50 rounded border border-gray-200 mt-4">
                <h4 className="col-span-2 text-xs font-bold text-gray-500">Geometry</h4>
                <div>
                    <label className="text-[10px] text-gray-400">Height</label>
                    <input type="number" value={Math.round(role.HEIGHT)} onChange={e => onUpdateRole(role.ID, { HEIGHT: Number(e.target.value) })} className="w-full text-xs border rounded px-1" />
                </div>
            </div>
        </div>
      );
  };

  const renderNodeForm = (node: NodeData) => {
    const showProcessId = node.TYPE === NodeType.DECISION || (node.TYPE === NodeType.UNIT_PROCESS && node.PROCESS_ID !== undefined && node.PROCESS_ID !== "");
    const isDivision = node.TYPE === NodeType.GROUP_DIVISION;
    const defaults = getNodeDefaults(node.TYPE);

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b pb-2">
           <h3 className="font-semibold text-gray-700">
             {node.TYPE.replace('_', ' ')}
           </h3>
           <button onClick={onDelete} className="text-red-500 hover:text-red-700 p-1" title="Delete Object">
             <Trash2 size={16} />
           </button>
        </div>

        {showProcessId && (
           <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Process ID</label>
            <input
              type="text"
              className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              value={node.PROCESS_ID || ''}
              onChange={(e) => onUpdateNode(node.ID, { PROCESS_ID: e.target.value })}
            />
          </div>
        )}

        <div>
           {node.TYPE === NodeType.TEXT_INPUT ? (
               <label className="block text-xs font-medium text-gray-500 mb-1">Name</label>
           ) : (
               <label className="block text-xs font-medium text-gray-500 mb-1">
                 {node.TYPE === NodeType.DECISION ? 'Condition Name' : 'Name'}
               </label>
           )}
          <textarea
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-16 resize-y"
            value={node.LABEL}
            onChange={(e) => onUpdateNode(node.ID, { LABEL: e.target.value })}
          />
        </div>

        {node.TYPE === NodeType.UNIT_PROCESS && (
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">URL</label>
            <input
              type="text"
              className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              value={node.URL || ''}
              onChange={(e) => onUpdateNode(node.ID, { URL: e.target.value })}
            />
          </div>
        )}

        {node.TYPE === NodeType.HELP && (
          <div className="flex items-center space-x-2">
            <input 
                type="checkbox" 
                id="helpVisible"
                checked={node.HELP_VISIBLE || false}
                onChange={(e) => onUpdateNode(node.ID, { HELP_VISIBLE: e.target.checked })}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="helpVisible" className="text-sm text-gray-700">Show Help Text on Map</label>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Description</label>
          <textarea
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-24 resize-none"
            value={node.DESCRIPTION || ''}
            onChange={(e) => onUpdateNode(node.ID, { DESCRIPTION: e.target.value })}
          />
        </div>

        {node.TYPE === NodeType.TEXT_INPUT && (
             <div className="mb-3">
                 <label className="block text-xs font-medium text-gray-500 mb-1">Shape</label>
                 <div className="flex bg-gray-100 p-1 rounded">
                     <button
                         className={`flex-1 text-xs py-1 rounded transition-colors ${!node.NODE_SHAPE || node.NODE_SHAPE === 'RECT' ? 'bg-white shadow text-blue-600 font-bold' : 'text-gray-500 hover:bg-gray-200'}`}
                         onClick={() => onUpdateNode(node.ID, { NODE_SHAPE: 'RECT' })}
                     >
                         Rect
                     </button>
                     <button
                         className={`flex-1 text-xs py-1 rounded transition-colors ${node.NODE_SHAPE === 'ROUNDED' ? 'bg-white shadow text-blue-600 font-bold' : 'text-gray-500 hover:bg-gray-200'}`}
                         onClick={() => onUpdateNode(node.ID, { NODE_SHAPE: 'ROUNDED' })}
                     >
                         Rounded
                     </button>
                      <button
                         className={`flex-1 text-xs py-1 rounded transition-colors ${node.NODE_SHAPE === 'NONE' ? 'bg-white shadow text-blue-600 font-bold' : 'text-gray-500 hover:bg-gray-200'}`}
                         onClick={() => onUpdateNode(node.ID, { NODE_SHAPE: 'NONE' })}
                     >
                         None
                     </button>
                 </div>
             </div>
        )}

        <div>
             <h4 className="font-semibold text-gray-700 text-xs mb-2">
                {isDivision ? "Division Body Style" : "Colors"}
             </h4>
             <div className="space-y-2">
                 {(isDivision || node.TYPE === NodeType.TEXT_INPUT) && (
                     <div className="flex items-center space-x-2 mb-2">
                         <input 
                            type="checkbox" 
                            id="noFill"
                            checked={node.BACKGROUND_COLOR === 'transparent'}
                            onChange={(e) => onUpdateNode(node.ID, { BACKGROUND_COLOR: e.target.checked ? 'transparent' : '#ffffff' })}
                            className="rounded border-gray-300 text-blue-600"
                         />
                         <label htmlFor="noFill" className="text-xs text-gray-600">No Fill (Transparent)</label>
                     </div>
                 )}

                 {node.BACKGROUND_COLOR !== 'transparent' && (
                    <>
                        <ColorPicker label="Fill Color" color={node.BACKGROUND_COLOR || defaults.fill} onChange={c => onUpdateNode(node.ID, { BACKGROUND_COLOR: c })} />
                        {(isDivision || node.TYPE === NodeType.TEXT_INPUT) && (
                             <div>
                                <div className="flex justify-between">
                                    <label className="text-[10px] text-gray-500">Fill Opacity</label>
                                    <span className="text-[10px] text-gray-500">{Math.round((node.FILL_OPACITY ?? 1) * 100)}%</span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" max="1" step="0.05"
                                    value={node.FILL_OPACITY ?? 1}
                                    onChange={(e) => onUpdateNode(node.ID, { FILL_OPACITY: parseFloat(e.target.value) })}
                                    className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                />
                             </div>
                        )}
                    </>
                 )}

                 <ColorPicker label="Border Color" color={node.BORDER_COLOR || defaults.stroke} onChange={c => onUpdateNode(node.ID, { BORDER_COLOR: c })} />
                 
                 {!isDivision && (
                    <ColorPicker label="Text Color" color={node.TEXT_COLOR || defaults.text} onChange={c => onUpdateNode(node.ID, { TEXT_COLOR: c })} />
                 )}
             </div>
        </div>

        {isDivision && (
             <div className="mt-4 pt-4 border-t border-gray-100">
                <h4 className="font-semibold text-gray-700 text-xs mb-2">Name Tag Style</h4>
                
                <div className="mb-3">
                    <label className="block text-xs font-medium text-gray-500 mb-1">Shape</label>
                    <div className="flex bg-gray-100 p-1 rounded">
                        <button
                            className={`flex-1 text-xs py-1 rounded transition-colors ${node.HEADER_SHAPE === 'RECT' ? 'bg-white shadow text-blue-600 font-bold' : 'text-gray-500 hover:bg-gray-200'}`}
                            onClick={() => onUpdateNode(node.ID, { HEADER_SHAPE: 'RECT' })}
                        >
                            Rect
                        </button>
                        <button
                            className={`flex-1 text-xs py-1 rounded transition-colors ${node.HEADER_SHAPE !== 'RECT' ? 'bg-white shadow text-blue-600 font-bold' : 'text-gray-500 hover:bg-gray-200'}`}
                            onClick={() => onUpdateNode(node.ID, { HEADER_SHAPE: 'ROUNDED' })}
                        >
                            Rounded
                        </button>
                    </div>
                </div>

                <div className="space-y-2">
                     <ColorPicker label="Tag Fill" color={node.HEADER_COLOR || 'transparent'} onChange={c => onUpdateNode(node.ID, { HEADER_COLOR: c })} />
                     <ColorPicker label="Tag Border" color={node.HEADER_BORDER_COLOR || 'transparent'} onChange={c => onUpdateNode(node.ID, { HEADER_BORDER_COLOR: c })} />
                     <ColorPicker label="Tag Text" color={node.HEADER_TEXT_COLOR || node.TEXT_COLOR || '#000000'} onChange={c => onUpdateNode(node.ID, { HEADER_TEXT_COLOR: c })} />
                </div>

                 <div className="grid grid-cols-2 gap-2 p-2 bg-gray-50 rounded border border-gray-200 mt-2">
                    <h4 className="col-span-2 text-xs font-bold text-gray-500">Tag Geometry</h4>
                    <div>
                        <label className="text-[10px] text-gray-400">W</label>
                        <input type="number" value={Math.round(node.HEADER_WIDTH || 100)} onChange={e => onUpdateNode(node.ID, { HEADER_WIDTH: Number(e.target.value) })} className="w-full text-xs border rounded px-1" />
                    </div>
                    <div>
                        <label className="text-[10px] text-gray-400">H</label>
                        <input type="number" value={Math.round(node.HEADER_HEIGHT || 24)} onChange={e => onUpdateNode(node.ID, { HEADER_HEIGHT: Number(e.target.value) })} className="w-full text-xs border rounded px-1" />
                    </div>
                 </div>
             </div>
        )}

        {renderGeometry(node.X, node.Y, node.WIDTH, node.HEIGHT, (u) => {
            if (node.TYPE === NodeType.UNIT_PROCESS && u.WIDTH !== undefined) {
                 u.WIDTH = Math.max(40, u.WIDTH);
            }
            if (node.TYPE === NodeType.UNIT_PROCESS && node.PROCESS_ID && u.HEIGHT !== undefined) {
                 u.HEIGHT = Math.max(40, u.HEIGHT);
            }
            onUpdateNode(node.ID, u);
        })}
      </div>
    );
  };

  const renderLinkForm = (link: LinkData) => {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-semibold text-gray-700">Connector Properties</h3>
            <button onClick={onDelete} className="text-red-500 hover:text-red-700 p-1" title="Delete Link">
             <Trash2 size={16} />
           </button>
        </div>
        
        <div>
           <label className="block text-xs font-medium text-gray-500 mb-1">Condition Label</label>
           <input
             type="text"
             className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
             value={link.LABEL || ''}
             onChange={(e) => onUpdateLink(link.ID, { LABEL: e.target.value })}
             placeholder="e.g. Yes/No"
           />
        </div>

         <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Description</label>
          <textarea
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-20 resize-none"
            value={link.DESCRIPTION || ''}
            onChange={(e) => onUpdateLink(link.ID, { DESCRIPTION: e.target.value })}
          />
        </div>
        
        <div>
             <ColorPicker label="Line Color" color={link.COLOR || '#6b7280'} onChange={c => onUpdateLink(link.ID, { COLOR: c })} />
        </div>
      </div>
    );
  };

  const renderPhaseForm = (phase: Phase) => {
    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
                <h3 className="font-semibold text-gray-700">Phase Details</h3>
                <button onClick={onDelete} className="text-red-500 hover:text-red-700 p-1" title="Delete Phase">
                    <Trash2 size={16} />
                </button>
            </div>

            <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Name</label>
                <input
                    type="text"
                    className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    value={phase.NAME}
                    onChange={(e) => onUpdatePhase(phase.ID, { NAME: e.target.value })}
                />
            </div>
            
            <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Width</label>
                <input
                    type="number"
                    className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    value={phase.WIDTH}
                    onChange={(e) => onUpdatePhase(phase.ID, { WIDTH: parseInt(e.target.value) || 50 })}
                />
            </div>

             <div>
                <ColorPicker label="Header Color" color={phase.COLOR || '#f3f4f6'} onChange={c => onUpdatePhase(phase.ID, { COLOR: c })} />
            </div>

            <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Description</label>
                <textarea
                    className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-24 resize-none"
                    value={phase.DESCRIPTION || ''}
                    onChange={(e) => onUpdatePhase(phase.ID, { DESCRIPTION: e.target.value })}
                    placeholder="Describe this phase..."
                />
            </div>
        </div>
    );
  };

  return (
    <div
      className={`fixed top-20 right-0 bottom-0 w-80 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out border-l border-gray-200 z-40 flex flex-col ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      }`}
    >
      <div className="flex items-center justify-between p-4 bg-blue-50 border-b border-gray-200">
        <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wide">
          {isObjectListMode ? 'Object Library' : 'Process Info'}
        </h2>
        <button onClick={onClose} className="text-gray-500 hover:text-gray-800 transition-colors">
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="p-4 flex-1 overflow-y-auto">
        {isObjectListMode ? (
            renderObjectList()
        ) : (
            selectedNode 
            ? renderNodeForm(selectedNode) 
            : selectedLink 
                ? renderLinkForm(selectedLink) 
                : selectedPhase
                    ? renderPhaseForm(selectedPhase)
                    : selectedRole
                        ? renderRoleForm(selectedRole)
                        : renderMapForm()
        )}
      </div>
    </div>
  );
};
