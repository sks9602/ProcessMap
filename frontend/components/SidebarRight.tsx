
import React, { useState, useMemo } from 'react';
import { ChevronRight, Trash2, Search, Filter, ArrowUpDown, GripVertical } from 'lucide-react';
import {
  NodeData,
  LinkData,
  NodeType,
  DiagramData,
  Role,
  Phase,
  LineStyle,
  type MapNameStyle,
  type ObjectLibraryItem,
  type ObjectLibraryUsage,
} from '../types';
import { ColorPicker } from './ColorPicker';
import { RichTextEditor } from './RichTextEditor';
import { getHelpVisibilityUpdates } from '../utils/helpLayout';
import { isObjectUsedInDiagram } from '../utils/objectLibrary';
import { getRichTextPlainText } from '../utils/richText';
import { getMapNameStyle } from '../utils/mapNameStyle';

/** Formats one persisted audit timestamp for the detailed inspector. */
const formatAuditDate = (value?: string): string => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(date);
};

/** Formats a compact calendar date for one-line Object Library metadata. */
const formatCompactAuditDate = (value?: string): string => value ? value.slice(0, 10) : '-';

/** Renders full inspector timestamps or a one-line Object Library summary. */
const AuditDates = ({ createdAt, updatedAt, compact = false }: { createdAt?: string; updatedAt?: string; compact?: boolean }) => (
  <div className={compact ? 'mt-2 border-t border-gray-100 pt-1 text-[10px] text-gray-400' : 'rounded border border-gray-200 bg-gray-50 p-2'}>
    {compact ? (
      <div className="overflow-hidden text-ellipsis whitespace-nowrap" title={`Created ${formatAuditDate(createdAt)} / Updated ${formatAuditDate(updatedAt)}`}>
        Created <time>{formatCompactAuditDate(createdAt)}</time> / Updated <time>{formatCompactAuditDate(updatedAt)}</time>
      </div>
    ) : (
      <>
        <h4 className="mb-2 text-xs font-bold text-gray-500">Upsert Dates</h4>
        <div className="space-y-1 text-xs">
          <div className="flex justify-between gap-2"><span>Created</span><time>{formatAuditDate(createdAt)}</time></div>
          <div className="flex justify-between gap-2"><span>Updated</span><time>{formatAuditDate(updatedAt)}</time></div>
        </div>
      </>
    )}
  </div>
);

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
  onUpdateMapNameStyle?: (updates: Partial<MapNameStyle>) => void;
  canEditMapName?: boolean;
  onDelete: () => void;
  
  isObjectListMode?: boolean;
  objectLibraryItems?: ObjectLibraryItem[];
  processMapOptions?: ObjectLibraryUsage[];
  onNavigateToDiagram?: (diagramId: string) => void;
  readOnly?: boolean;
}

/** Renders the Object Library or the selected Process Map entity inspector. */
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
  onUpdateMapNameStyle = () => undefined,
  canEditMapName = true,
  onDelete,
  isObjectListMode = false,
  objectLibraryItems = [],
  processMapOptions = [],
  onNavigateToDiagram = () => undefined,
  readOnly = false
}) => {
  
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<NodeType | 'ALL'>('ALL');
  const [filterDiagramId, setFilterDiagramId] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');
  const [selectedUsageByItem, setSelectedUsageByItem] = useState<Record<string, string>>({});
  const effectiveFilterDiagramId = filterDiagramId === 'ALL' || processMapOptions.some(option => option.diagramId === filterDiagramId)
    ? filterDiagramId
    : 'ALL';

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

  const filteredItems = useMemo(() => {
      const items = objectLibraryItems.filter(item => {
          const matchType = filterType === 'ALL' || item.node.TYPE === filterType;
          const matchDiagram = effectiveFilterDiagramId === 'ALL' || item.usages.some(usage => usage.diagramId === effectiveFilterDiagramId);
          const matchSearch = getRichTextPlainText(item.node.LABEL).toLowerCase().includes(searchTerm.toLowerCase()) ||
                              Boolean(item.node.PROCESS_ID?.toLowerCase().includes(searchTerm.toLowerCase()));
          return matchType && matchDiagram && matchSearch;
      });

      items.sort((a, b) => {
          const labelA = getRichTextPlainText(a.node.LABEL).toLowerCase();
          const labelB = getRichTextPlainText(b.node.LABEL).toLowerCase();
          if (sortOrder === 'ASC') return labelA.localeCompare(labelB);
          return labelB.localeCompare(labelA);
      });

      return items;
  }, [effectiveFilterDiagramId, filterType, objectLibraryItems, searchTerm, sortOrder]);

  /** Starts an Object Library copy only when the active Map is editable and does not contain it. */
  const handleDragStart = (e: React.DragEvent, item: ObjectLibraryItem) => {
      if (readOnly || isObjectUsedInDiagram(item, activeDiagram.ID)) {
          e.preventDefault();
          return;
      }
      e.dataTransfer.setData('application/react-flow-node', JSON.stringify(item.node));
      e.dataTransfer.effectAllowed = 'copy';
  };

  /** Stores one card's destination without navigating until its Goto button is clicked. */
  const handleUsageSelection = (itemKey: string, diagramId: string) => {
      setSelectedUsageByItem(current => ({ ...current, [itemKey]: diagramId }));
  };

  /** Navigates to the Process Map selected for one Object Library card. */
  const handleNavigateUsage = (item: ObjectLibraryItem) => {
      const diagramId = selectedUsageByItem[item.key];
      if (diagramId && item.usages.some(usage => usage.diagramId === diagramId)) onNavigateToDiagram(diagramId);
  };

  /** Renders searchable project objects with usage navigation and guarded drag handles. */
  const renderObjectList = () => (
      <div className="flex flex-col h-full">
          <div className="flex items-center justify-between border-b pb-2 mb-2">
            <h3 className="font-semibold text-gray-700">Project Process Objects</h3>
            <span className="text-xs bg-gray-100 px-2 py-0.5 rounded-full text-gray-500">{filteredItems.length}</span>
          </div>
          
          <div className="space-y-2 mb-4">
              <div className="relative">
                  <Search size={14} className="absolute left-2 top-1.5 text-gray-400" />
                  <input 
                    type="text" 
                    aria-label="Search name or ID"
                    placeholder="Search name or ID..." 
                    className="w-full pl-7 pr-2 py-1 text-sm border rounded focus:ring-2 focus:ring-blue-500 outline-none"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
              </div>
              
              <div className="flex space-x-2">
                  <div className="relative flex-1">
                      <select 
                        aria-label="Filter object type"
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
              <div className="relative">
                  <select
                    aria-label="Filter Process Map"
                    className="w-full rounded border bg-white px-1 py-1 pr-5 text-xs outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    value={effectiveFilterDiagramId}
                    onChange={(event) => setFilterDiagramId(event.target.value)}
                  >
                    <option value="ALL">All Process Maps</option>
                    {processMapOptions.map(option => (
                      <option key={option.diagramId} value={option.diagramId}>{option.diagramName}</option>
                    ))}
                  </select>
                  <Filter size={10} className="pointer-events-none absolute right-1.5 top-1.5 text-gray-400" />
              </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pb-4">
              {filteredItems.length === 0 ? (
                  <div className="text-center py-8 text-gray-400 text-xs italic">
                      No matching objects found.
                  </div>
              ) : (
                  filteredItems.map(item => {
                    const node = item.node;
                    const displayName = getRichTextPlainText(node.LABEL);
                    const usedInActiveMap = isObjectUsedInDiagram(item, activeDiagram.ID);
                    const canDrag = !readOnly && !usedInActiveMap;
                    const dragTitle = readOnly ? 'Lock & Edit 후 추가할 수 있습니다.' : usedInActiveMap ? '현재 Process Map에 이미 사용 중입니다.' : 'Drag to Map';
                    const storedUsageId = selectedUsageByItem[item.key];
                    const selectedUsageId = storedUsageId && item.usages.some(usage => usage.diagramId === storedUsageId) ? storedUsageId : '';
                    return (
                      <div key={item.key} className="border rounded p-2 bg-white group transition-all hover:border-blue-300 hover:shadow-sm">
                          <div className="mb-1 flex items-center gap-1">
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  node.TYPE === NodeType.UNIT_PROCESS ? 'bg-blue-100 text-blue-700' :
                                  node.TYPE === NodeType.GROUP_PROCESS ? 'bg-green-100 text-green-700' :
                                  'bg-purple-100 text-purple-700'
                              }`}>
                                  {node.TYPE === NodeType.UNIT_PROCESS ? 'Unit' : 
                                   node.TYPE === NodeType.GROUP_PROCESS ? 'Group' : 'Division'}
                              </span>
                              <select
                                id={`object-usage-${item.key}`}
                                aria-label={`${displayName} used Process Map`}
                                value={selectedUsageId}
                                onChange={event => handleUsageSelection(item.key, event.target.value)}
                                className="h-6 min-w-0 flex-1 rounded border border-gray-200 bg-white px-1 text-[10px] text-gray-600 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                              >
                                <option value="" disabled>Process Map...</option>
                                {item.usages.map(usage => <option key={usage.diagramId} value={usage.diagramId}>{usage.diagramName}</option>)}
                              </select>
                              <button
                                type="button"
                                disabled={!selectedUsageId}
                                onClick={() => handleNavigateUsage(item)}
                                className="h-6 rounded border border-blue-200 px-1.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-300"
                                aria-label={`Goto ${displayName} Process Map`}
                              >
                                Goto
                              </button>
                              <button
                                type="button"
                                draggable={canDrag}
                                disabled={!canDrag}
                                onDragStart={(event) => handleDragStart(event, item)}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-300"
                                aria-label={`${displayName} Drag to Map`}
                                title={dragTitle}
                              >
                                <GripVertical size={16} />
                              </button>
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-sm font-medium text-gray-800 line-clamp-2">
                                {displayName}
                            </div>
                            {node.PROCESS_ID && <span className="shrink-0 font-mono text-[10px] text-gray-400">{node.PROCESS_ID}</span>}
                          </div>
                          <AuditDates createdAt={node.CREATED_AT} updatedAt={node.UPDATED_AT} compact />
                      </div>
                    );
                  })
              )}
          </div>
      </div>
  );

  const renderMapForm = () => {
    const mapNameStyle = getMapNameStyle(activeDiagram.MAP_NAME_STYLE);
    const updateMapNameStyle = (updates: Partial<MapNameStyle>) => {
      if (canEditMapName) onUpdateMapNameStyle(updates);
    };
    const geometryFields: Array<{ key: 'X' | 'Y' | 'WIDTH' | 'HEIGHT'; label: string }> = [
      { key: 'X', label: 'X' },
      { key: 'Y', label: 'Y' },
      { key: 'WIDTH', label: 'W' },
      { key: 'HEIGHT', label: 'H' },
    ];

    return (
    <div className="space-y-3">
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
            aria-label="Map Name"
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            value={activeDiagram.NAME}
            disabled={!canEditMapName}
            title={!canEditMapName ? 'Only an OWNER holding the Map lock can change the Map Name.' : undefined}
            onChange={(e) => {
              if (canEditMapName) onUpdateDiagram({ NAME: e.target.value });
            }}
            />
            {!canEditMapName && <p className="mt-1 text-[10px] text-amber-700">Map Name and its style can be changed only by an OWNER holding the Map lock.</p>}
        </div>
        <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Description</label>
            <textarea
            aria-label="Map Description"
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-24 resize-none"
            value={activeDiagram.DESCRIPTION}
            onChange={(e) => onUpdateDiagram({ DESCRIPTION: e.target.value })}
            />
        </div>
        <fieldset disabled={!canEditMapName} className="space-y-3 rounded border border-gray-200 bg-gray-50 p-2">
          <legend className="px-1 text-xs font-bold text-gray-600">Map Name Style · All Pages</legend>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-[10px] text-gray-500">
              Font
              <select
                aria-label="Map Name Font"
                value={mapNameStyle.FONT_FAMILY}
                onChange={event => updateMapNameStyle({ FONT_FAMILY: event.target.value })}
                className="mt-0.5 w-full rounded border bg-white px-1 py-1 text-xs"
              >
                <option value="ui-sans-serif, system-ui, sans-serif">Sans Serif</option>
                <option value="Georgia, serif">Serif</option>
                <option value="ui-monospace, SFMono-Regular, monospace">Monospace</option>
              </select>
            </label>
            <label className="text-[10px] text-gray-500">
              Size
              <input
                aria-label="Map Name Font Size"
                type="number"
                min={8}
                max={48}
                value={mapNameStyle.FONT_SIZE}
                onChange={event => updateMapNameStyle({ FONT_SIZE: Math.max(8, Math.min(48, Number(event.target.value))) })}
                className="mt-0.5 w-full rounded border bg-white px-1 py-1 text-xs"
              />
            </label>
          </div>

          <div className="flex gap-4 text-xs text-gray-600">
            <label className="inline-flex items-center gap-1">
              <input type="checkbox" aria-label="Map Name Bold" checked={mapNameStyle.FONT_WEIGHT === 'bold'} onChange={event => updateMapNameStyle({ FONT_WEIGHT: event.target.checked ? 'bold' : 'normal' })} />
              Bold
            </label>
            <label className="inline-flex items-center gap-1">
              <input type="checkbox" aria-label="Map Name Italic" checked={mapNameStyle.FONT_STYLE === 'italic'} onChange={event => updateMapNameStyle({ FONT_STYLE: event.target.checked ? 'italic' : 'normal' })} />
              Italic
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <ColorPicker label="Map Name Text" color={mapNameStyle.TEXT_COLOR} inputPlaceholder="#HEX" onChange={color => updateMapNameStyle({ TEXT_COLOR: color })} />
            <ColorPicker label="Map Name Background" color={mapNameStyle.BACKGROUND_COLOR} inputPlaceholder="#HEX" onChange={color => updateMapNameStyle({ BACKGROUND_COLOR: color })} />
            <ColorPicker label="Map Name Border" color={mapNameStyle.BORDER_COLOR} inputPlaceholder="#HEX" onChange={color => updateMapNameStyle({ BORDER_COLOR: color })} />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="text-[10px] text-gray-500">
              Border
              <select aria-label="Map Name Border Style" value={mapNameStyle.BORDER_STYLE} onChange={event => updateMapNameStyle({ BORDER_STYLE: event.target.value as LineStyle })} className="mt-0.5 w-full rounded border bg-white px-1 py-1 text-xs">
                <option value={LineStyle.SOLID}>Solid</option>
                <option value={LineStyle.DASHED}>Dashed</option>
                <option value={LineStyle.DOTTED}>Dotted</option>
              </select>
            </label>
            <label className="text-[10px] text-gray-500">
              Width
              <input aria-label="Map Name Border Width" type="number" min={0} max={8} value={mapNameStyle.BORDER_WIDTH} onChange={event => updateMapNameStyle({ BORDER_WIDTH: Math.max(0, Math.min(8, Number(event.target.value))) })} className="mt-0.5 w-full rounded border bg-white px-1 py-1 text-xs" />
            </label>
            <label className="text-[10px] text-gray-500">
              Radius
              <input aria-label="Map Name Border Radius" type="number" min={0} max={40} value={mapNameStyle.BORDER_RADIUS} onChange={event => updateMapNameStyle({ BORDER_RADIUS: Math.max(0, Math.min(40, Number(event.target.value))) })} className="mt-0.5 w-full rounded border bg-white px-1 py-1 text-xs" />
            </label>
          </div>

          <div className="flex items-center gap-2 rounded border border-gray-200 bg-white p-2">
            <h4 className="w-14 shrink-0 text-xs font-bold text-gray-500">Geometry</h4>
            <div className="grid min-w-0 flex-1 grid-cols-4 gap-1">
              {geometryFields.map(field => (
                <label key={field.key} className="text-[10px] text-gray-400">
                  {field.label}
                  <input
                    aria-label={`Map Name ${field.label}`}
                    type="number"
                    min={field.key === 'WIDTH' ? 80 : field.key === 'HEIGHT' ? 20 : 0}
                    value={Math.round(mapNameStyle[field.key])}
                    onChange={event => {
                      const minimum = field.key === 'WIDTH' ? 80 : field.key === 'HEIGHT' ? 20 : 0;
                      updateMapNameStyle({ [field.key]: Math.max(minimum, Number(event.target.value)) });
                    }}
                    className="w-full rounded border px-1 text-xs"
                  />
                </label>
              ))}
            </div>
          </div>
        </fieldset>
        <AuditDates createdAt={activeDiagram.CREATED_AT} updatedAt={activeDiagram.UPDATED_AT} />
    </div>
    );
  };

  const renderGeometry = (x: number, y: number, w: number, h: number, onChange: (updates: any) => void) => (
      <div className="mt-2 flex items-center gap-2 rounded border border-gray-200 bg-gray-50 p-2">
          <h4 className="w-14 shrink-0 text-xs font-bold text-gray-500">Geometry</h4>
          <div className="grid min-w-0 flex-1 grid-cols-4 gap-1">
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
    const showUnitProcessSplitColors = node.TYPE === NodeType.UNIT_PROCESS && Boolean(node.PROCESS_ID);
    const isDivision = node.TYPE === NodeType.GROUP_DIVISION;
    const defaults = getNodeDefaults(node.TYPE);

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between border-b pb-1">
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
          {node.TYPE === NodeType.UNIT_PROCESS ? (
            <RichTextEditor
              id={`unit-process-name-${node.ID}`}
              value={node.LABEL}
              onChange={label => onUpdateNode(node.ID, { LABEL: label })}
              readOnly={readOnly}
              ariaLabel="Name rich text"
              toolbarAriaLabel="Name formatting"
              editorClassName="min-h-12 max-h-28"
            />
          ) : (
            <textarea
              className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-16 resize-y"
              value={node.LABEL}
              onChange={(e) => onUpdateNode(node.ID, { LABEL: e.target.value })}
            />
          )}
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
                onChange={(e) => onUpdateNode(node.ID, getHelpVisibilityUpdates(node, e.target.checked))}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="helpVisible" className="text-sm text-gray-700">Show Help Text on Map</label>
          </div>
        )}

        <div>
          <label htmlFor={node.TYPE === NodeType.HELP ? `help-description-${node.ID}` : `node-description-${node.ID}`} className="block text-xs font-medium text-gray-500 mb-1">Description</label>
          {node.TYPE === NodeType.HELP ? (
            <RichTextEditor
              id={`help-description-${node.ID}`}
              value={node.DESCRIPTION || ''}
              onChange={description => onUpdateNode(node.ID, { DESCRIPTION: description })}
              readOnly={readOnly}
            />
          ) : (
            <textarea
              id={`node-description-${node.ID}`}
              className="h-16 w-full resize-none rounded border border-gray-300 px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              value={node.DESCRIPTION || ''}
              onChange={(e) => onUpdateNode(node.ID, { DESCRIPTION: e.target.value })}
            />
          )}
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
             <div className="space-y-1">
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

                 {node.BACKGROUND_COLOR !== 'transparent' && !showUnitProcessSplitColors && (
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

                 {showUnitProcessSplitColors && (
                   <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                     <ColorPicker label="Process ID Fill" color={node.PROCESS_ID_FILL_COLOR || node.BACKGROUND_COLOR || '#f9fafb'} onChange={c => onUpdateNode(node.ID, { PROCESS_ID_FILL_COLOR: c })} />
                     <ColorPicker label="Process ID Text" color={node.PROCESS_ID_TEXT_COLOR || node.TEXT_COLOR || '#4b5563'} onChange={c => onUpdateNode(node.ID, { PROCESS_ID_TEXT_COLOR: c })} />
                     <ColorPicker label="Name Fill" color={node.NAME_FILL_COLOR || node.BACKGROUND_COLOR || defaults.fill} onChange={c => onUpdateNode(node.ID, { NAME_FILL_COLOR: c, BACKGROUND_COLOR: c })} />
                     <ColorPicker label="Name Text" color={node.NAME_TEXT_COLOR || node.TEXT_COLOR || defaults.text} onChange={c => onUpdateNode(node.ID, { NAME_TEXT_COLOR: c, TEXT_COLOR: c })} />
                   </div>
                 )}

                 <ColorPicker label="Border Color" color={node.BORDER_COLOR || defaults.stroke} onChange={c => onUpdateNode(node.ID, { BORDER_COLOR: c })} />
                 
                 {!isDivision && !showUnitProcessSplitColors && (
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
        <AuditDates createdAt={node.CREATED_AT} updatedAt={node.UPDATED_AT} />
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
        <button onClick={onClose} className="text-gray-500 hover:text-gray-800 transition-colors" aria-label="Close Process Info">
          <ChevronRight size={20} />
        </button>
      </div>

      <div data-testid="right-sidebar-scroll" className="flex-1 overflow-y-auto px-3 py-2" aria-readonly={readOnly}>
        {isObjectListMode ? renderObjectList() : (
          <fieldset
            disabled={readOnly}
            className="min-h-full min-w-0 [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-40 [&_input:disabled]:cursor-not-allowed [&_select:disabled]:cursor-not-allowed [&_textarea:disabled]:cursor-not-allowed"
          >
            {selectedNode
              ? renderNodeForm(selectedNode)
              : selectedLink
                  ? renderLinkForm(selectedLink)
                  : selectedPhase
                      ? renderPhaseForm(selectedPhase)
                      : selectedRole
                      ? renderRoleForm(selectedRole)
                          : renderMapForm()}
          </fieldset>
        )}
      </div>
    </div>
  );
};
