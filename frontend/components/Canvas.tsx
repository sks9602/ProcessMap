
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  NodeData, LinkData, Role, NodeType, ContextMenuState, ToolMode, Coordinates, LineStyle, ResizeHandle, LinkType, Phase, PaperSize 
} from '../types';
import { getLinkPathInfo, isPointInRect, isPointOnRectBorder, getNearestPerimeterPoint, getAbsoluteAnchor, generatePathWithJumps, SegmentHandle } from '../utils/geometry';
import { ChevronRight, Home, HelpCircle, GripHorizontal } from 'lucide-react';
import { DEFAULT_PHASE_HEIGHT } from '../constants';
import { getPaperDimensions, PAPER_SIZES } from '../paperSizes';

interface CanvasProps {
  mapName: string;
  nodes: NodeData[];
  links: LinkData[];
  roles: Role[];
  phases: Phase[];
  phaseHeight: number;
  paperSize: PaperSize;
  hideProcessIds?: boolean;
  viewStack: { id: string, name: string }[];
  currentViewId: string | null;
  toolMode: ToolMode;
  selectedNodeIds: Set<string>;
  selectedLinkIds: Set<string>;
  
  onNodesMove: (updates: { id: string, x: number, y: number }[]) => void;
  onNodeResize: (id: string, x: number, y: number, width: number, height: number) => void;
  onRoleResize: (id: string, newHeight: number) => void;
  onRoleReorder: (draggedRoleId: string, targetRoleId: string) => void;
  onPhaseResize: (id: string, newWidth: number) => void;
  onPhaseHeightChange: (newHeight: number) => void;
  onPaperSizeChange: (paperSize: PaperSize) => void;
  onAddLink: (sourceId: string, targetId: string) => void;
  onUpdateNode: (id: string, updates: Partial<NodeData>) => void; 
  onUpdateLink: (id: string, updates: Partial<LinkData>) => void;
  onSelectionChange: (nodeIds: string[], linkIds: string[]) => void;
  onNavigate: (viewId: string | null, name?: string) => void;
  onContextMenu: (state: ContextMenuState) => void;
  onBackgroundClick: (e: React.MouseEvent, x: number, y: number) => void;
  onDoubleClickHandler: (type: 'NODE' | 'LINK' | 'MAP' | 'PHASE' | 'ROLE', id?: string) => void;
  
  onDropNode?: (nodeData: NodeData, x: number, y: number) => void;
  showPhaseSeparators?: boolean;
}

const CM_PIXELS = 37.8;
const RULER_SIZE = 16;
const DEFAULT_HEADER_W = 100;
const DEFAULT_HEADER_H = 24;

/** Converts the persisted line pattern into an SVG dash array shared by objects and connectors. */
function getStrokeDashArray(style?: LineStyle): string | undefined {
  if (style === LineStyle.DASHED) return '5,5';
  if (style === LineStyle.DOTTED) return '2,2';
  return undefined;
}

/** Returns a node's effective border width while preserving legacy object defaults. */
function getNodeBorderWidth(node: NodeData): number {
  return node.BORDER_WIDTH ?? (node.TYPE === NodeType.END ? 3 : 1);
}

// Common inline styles for SVG export compatibility
const FONT_FAMILY = 'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"';

const BASE_TEXT_STYLE: React.CSSProperties = {
    fontFamily: FONT_FAMILY,
    fontSize: '12px',
    lineHeight: 1.25,
};

const FLEX_CENTER_STYLE: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    textAlign: 'center',
    wordBreak: 'break-word',
    whiteSpace: 'pre-wrap',
    boxSizing: 'border-box', // Ensure padding is handled correctly in sizing
};

export const Canvas: React.FC<CanvasProps> = ({
  mapName,
  nodes,
  links,
  roles,
  phases,
  phaseHeight,
  paperSize,
  hideProcessIds,
  viewStack,
  currentViewId,
  toolMode,
  selectedNodeIds,
  selectedLinkIds,
  onNodesMove,
  onNodeResize,
  onRoleResize,
  onRoleReorder,
  onPhaseResize,
  onPhaseHeightChange,
  onPaperSizeChange,
  onAddLink,
  onUpdateNode,
  onUpdateLink,
  onSelectionChange,
  onNavigate,
  onContextMenu,
  onBackgroundClick,
  onDoubleClickHandler,
  onDropNode,
  showPhaseSeparators
}) => {
  const paper = getPaperDimensions(paperSize);
  const canvasWidth = paper.width;
  const canvasHeight = paper.height;
  const svgRef = useRef<SVGSVGElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const hRulerRef = useRef<HTMLDivElement>(null);
  const vRulerRef = useRef<HTMLDivElement>(null);
  
  const [dragState, setDragState] = useState<{
    type: 'NODE' | 'ROLE_BORDER' | 'ROLE_HEADER' | 'PHASE_BORDER' | 'PHASE_HEIGHT' | 'SELECTION_BOX' | 'CONNECTING' | 'LINK_ANCHOR' | 'LINK_SEGMENT' | 'RESIZE' | 'DIVISION_HEADER' | 'DIVISION_HEADER_RESIZE' | null;
    targetId?: string; 
    handleType?: string; 
    startX: number;
    startY: number;
    initialData?: any;
    currentX?: number; 
    currentY?: number;
  }>({ type: null, startX: 0, startY: 0 });

  const visibleNodes = useMemo(() => {
    const filtered = nodes.filter(n => n.PARENT_ID === currentViewId);
    if (!hideProcessIds) return filtered;

    return filtered.map(n => {
       if (n.TYPE === NodeType.UNIT_PROCESS && n.PROCESS_ID) {
            // Adjust height when process ID is hidden to maintain visual balance
            const originalHeight = n.HEIGHT;
            const newHeight = Math.max(30, originalHeight - 20);
            
            // Adjust Y to preserve the vertical center of the node.
            // This ensures alignment (especially center alignment) and link connections remain stable.
            const heightDiff = originalHeight - newHeight;
            const newY = n.Y + (heightDiff / 2);

            return { ...n, HEIGHT: newHeight, Y: newY };
       }
       return n;
    });
  }, [nodes, currentViewId, hideProcessIds]);

  const visibleLinks = links.filter(l => l.PARENT_ID === currentViewId);

  const divisionNodes = visibleNodes.filter(n => n.TYPE === NodeType.GROUP_DIVISION);
  const standardNodes = visibleNodes.filter(n => n.TYPE !== NodeType.GROUP_DIVISION);

  const currentPhaseHeight = phases.length > 0 ? (phaseHeight || DEFAULT_PHASE_HEIGHT) : 0;
  const roleOffsetY = currentPhaseHeight;

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    if (hRulerRef.current) {
        hRulerRef.current.scrollLeft = target.scrollLeft;
    }
    if (vRulerRef.current) {
        vRulerRef.current.scrollTop = target.scrollTop;
    }
  };

  const getLocalHandlePos = (width: number, height: number, h: ResizeHandle): Coordinates => {
      switch(h) {
          case 'nw': return { X: 0, Y: 0 };
          case 'n': return { X: width/2, Y: 0 };
          case 'ne': return { X: width, Y: 0 };
          case 'e': return { X: width, Y: height/2 };
          case 'se': return { X: width, Y: height };
          case 's': return { X: width/2, Y: height };
          case 'sw': return { X: 0, Y: height };
          case 'w': return { X: 0, Y: height/2 };
      }
  };

  const getGlobalHandlePos = (node: NodeData, h: ResizeHandle): Coordinates => {
      const local = getLocalHandlePos(node.WIDTH, node.HEIGHT, h);
      return { X: node.X + local.X, Y: node.Y + local.Y };
  };

  const getHeaderRect = (node: NodeData) => ({
      X: node.HEADER_X ?? 5,
      Y: node.HEADER_Y ?? 15,
      WIDTH: node.HEADER_WIDTH ?? DEFAULT_HEADER_W,
      HEIGHT: node.HEADER_HEIGHT ?? DEFAULT_HEADER_H
  });

  const getAbsHeaderRect = (node: NodeData) => {
      const r = getHeaderRect(node);
      return {
          X: node.X + r.X,
          Y: node.Y + r.Y,
          WIDTH: r.WIDTH,
          HEIGHT: r.HEIGHT
      };
  };

  const getRoleTreeHeight = (role: Role, allRoles: Role[]): number => {
      const children = allRoles.filter(r => r.PARENT_ID === role.ID).sort((a,b) => a.ORDER - b.ORDER);
      if (children.length === 0) return role.HEIGHT;
      return children.reduce((sum, child) => sum + getRoleTreeHeight(child, allRoles), 0);
  };

  const getCalculatedRoleLayout = (allRoles: Role[]) => {
      const result: { role: Role, y: number, totalHeight: number, level: number, hasChildren: boolean }[] = [];
      
      const traverse = (parentId: string | null, level: number, startY: number) => {
          const siblings = allRoles.filter(r => (r.PARENT_ID ?? null) === parentId).sort((a,b) => a.ORDER - b.ORDER);
          let localY = startY;
          
          siblings.forEach(r => {
              const children = allRoles.filter(child => child.PARENT_ID === r.ID);
              const hasChildren = children.length > 0;
              const height = getRoleTreeHeight(r, allRoles);
              
              result.push({ role: r, y: localY, totalHeight: height, level, hasChildren });
              
              traverse(r.ID, level + 1, localY); 
              
              localY += height;
          });
      };
      
      traverse(null, 0, roleOffsetY);
      return result;
  };
  
  const calculatedRoleLayout = React.useMemo(() => getCalculatedRoleLayout(roles), [roles, roleOffsetY]);

  const getSVGPoint = (e: React.MouseEvent | React.DragEvent) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM()?.inverse());
  };

  const linkLayouts = React.useMemo(() => {
      const layouts: Record<string, { path: string, points: Coordinates[], segmentHandles: SegmentHandle[] }> = {};
      visibleLinks.forEach(link => {
          const source = visibleNodes.find(n => n.ID === link.SOURCE_ID);
          const target = visibleNodes.find(n => n.ID === link.TARGET_ID);
          if (source && target) {
              layouts[link.ID] = getLinkPathInfo(source, target, link, visibleNodes);
          }
      });
      return layouts;
  }, [visibleLinks, visibleNodes, nodes]); 

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; 
    const svgP = getSVGPoint(e);
    
    let cumulativePhaseX = 0;
    const maxLevel = calculatedRoleLayout.reduce((max, item) => Math.max(max, item.level), 0);
    const INDENT = 20;
    const HEADER_BASE_WIDTH = 40;
    const roleHeaderWidth = (maxLevel * INDENT) + HEADER_BASE_WIDTH;
    const phaseStartX = roleHeaderWidth; 
    cumulativePhaseX = phaseStartX;

    if (phases.length > 0) {
        if (Math.abs(svgP.y - currentPhaseHeight) < 6 && svgP.x > phaseStartX) {
             setDragState({
                type: 'PHASE_HEIGHT',
                startX: svgP.x,
                startY: svgP.y,
                initialData: { height: currentPhaseHeight }
            });
            e.stopPropagation(); return;
        }
    }

    for(const phase of phases) {
        const handleX = cumulativePhaseX + phase.WIDTH;
        if (Math.abs(svgP.x - handleX) < 6 && svgP.y < currentPhaseHeight) {
            setDragState({
                type: 'PHASE_BORDER',
                targetId: phase.ID,
                startX: svgP.x,
                startY: svgP.y,
                initialData: { width: phase.WIDTH }
            });
            e.stopPropagation(); return;
        }
        cumulativePhaseX += phase.WIDTH;
    }


    if (selectedNodeIds.size === 1) {
        const nodeId = Array.from(selectedNodeIds)[0];
        const node = visibleNodes.find(n => n.ID === nodeId);
        if (node && node.TYPE === NodeType.GROUP_DIVISION) {
             const hRect = getAbsHeaderRect(node);
             const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
             for (const h of handles) {
                 const local = getLocalHandlePos(hRect.WIDTH, hRect.HEIGHT, h as ResizeHandle);
                 const hPos = { x: hRect.X + local.X, y: hRect.Y + local.Y };
                 if (Math.hypot(svgP.x - hPos.x, svgP.y - hPos.y) < 6) {
                     setDragState({
                         type: 'DIVISION_HEADER_RESIZE',
                         targetId: nodeId,
                         handleType: h,
                         startX: svgP.x,
                         startY: svgP.y,
                         initialData: { 
                             x: node.HEADER_X ?? 5, 
                             y: node.HEADER_Y ?? 15, 
                             width: node.HEADER_WIDTH ?? DEFAULT_HEADER_W, 
                             height: node.HEADER_HEIGHT ?? DEFAULT_HEADER_H 
                         }
                     });
                     e.stopPropagation(); return;
                 }
             }
        }
    }


    if (selectedNodeIds.size === 1) {
        const nodeId = Array.from(selectedNodeIds)[0];
        const node = visibleNodes.find(n => n.ID === nodeId);
        if (node && node.TYPE !== NodeType.START && node.TYPE !== NodeType.END) {
             const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
             for (const h of handles) {
                 const hPos = getGlobalHandlePos(node, h as ResizeHandle);
                 if (Math.hypot(svgP.x - hPos.X, svgP.y - hPos.Y) < 8) {
                     setDragState({
                         type: 'RESIZE',
                         targetId: nodeId,
                         handleType: h,
                         startX: svgP.x,
                         startY: svgP.y,
                         initialData: { x: node.X, y: node.Y, width: node.WIDTH, height: node.HEIGHT }
                     });
                     e.stopPropagation(); return;
                 }
             }
        }
    }

    if (selectedLinkIds.size === 1) {
        const linkId = Array.from(selectedLinkIds)[0];
        const link = visibleLinks.find(l => l.ID === linkId);
        if (link) {
            const layout = linkLayouts[link.ID];
            if (layout && layout.points.length >= 2) {
                const startPos = layout.points[0];
                const endPos = layout.points[layout.points.length - 1];

                if (Math.hypot(svgP.x - startPos.X, svgP.y - startPos.Y) < 12) {
                     setDragState({ type: 'LINK_ANCHOR', targetId: link.ID, handleType: 'source', startX: svgP.x, startY: svgP.y });
                     e.stopPropagation(); return;
                }
                if (Math.hypot(svgP.x - endPos.X, svgP.y - endPos.Y) < 12) {
                     setDragState({ type: 'LINK_ANCHOR', targetId: link.ID, handleType: 'target', startX: svgP.x, startY: svgP.y });
                     e.stopPropagation(); return;
                }
            }
            if (layout && layout.segmentHandles) {
                for (let i = 0; i < layout.segmentHandles.length; i++) {
                     const h = layout.segmentHandles[i];
                     if (Math.hypot(svgP.x - h.X, svgP.y - h.Y) < 8) {
                         const currentVal = h.isVertical ? h.X : h.Y;
                         
                         setDragState({
                             type: 'LINK_SEGMENT',
                             targetId: link.ID,
                             handleType: h.isVertical ? 'vertical' : 'horizontal', 
                             startX: svgP.x,
                             startY: svgP.y,
                             initialData: { startValue: currentVal, handleIndex: h.handleIndex }
                         });
                         e.stopPropagation(); return;
                     }
                }
            }
        }
    }

    const headerTotalWidth = roleHeaderWidth;

    for (const item of calculatedRoleLayout) {
        if (!item.hasChildren) {
             const handleY = item.y + item.role.HEIGHT;
             const handleXStart = item.level * INDENT;
             if (Math.abs(svgP.y - handleY) < 6 && svgP.x > handleXStart && svgP.x <= headerTotalWidth) {
                 setDragState({
                    type: 'ROLE_BORDER',
                    targetId: item.role.ID,
                    startX: svgP.x,
                    startY: svgP.y,
                    initialData: { height: item.role.HEIGHT }
                });
                e.stopPropagation(); return;
             }
        }
    }

    const clickedStandardNode = [...standardNodes].reverse().find(n => 
      isPointInRect(svgP.x, svgP.y, { X: n.X, Y: n.Y, WIDTH: n.WIDTH, HEIGHT: n.HEIGHT })
    );

    let clickedNode = clickedStandardNode;
    if (!clickedNode) {
        const clickedDivision = [...divisionNodes].reverse().find(n => 
            isPointOnRectBorder(svgP.x, svgP.y, { X: n.X, Y: n.Y, WIDTH: n.WIDTH, HEIGHT: n.HEIGHT }, 20)
        );
        clickedNode = clickedDivision;
    }

    if (clickedNode) {
      if (toolMode.startsWith('CONNECT')) {
        setDragState({
          type: 'CONNECTING',
          targetId: clickedNode.ID,
          startX: svgP.x,
          startY: svgP.y,
          currentX: svgP.x,
          currentY: svgP.y
        });
      } else {
        const alreadySelected = selectedNodeIds.has(clickedNode.ID);
        let newSelection = new Set(selectedNodeIds);
        if (e.ctrlKey) {
            if (alreadySelected) newSelection.delete(clickedNode.ID);
            else newSelection.add(clickedNode.ID);
        } else {
            if (!alreadySelected) newSelection = new Set([clickedNode.ID]);
        }
        onSelectionChange(Array.from(newSelection), []);
        if (newSelection.has(clickedNode.ID)) {
            setDragState({
            type: 'NODE',
            targetId: clickedNode.ID, 
            startX: svgP.x,
            startY: svgP.y,
            initialData: { 
                nodes: Array.from(newSelection).map(id => {
                    // CRITICAL: Use `nodes` (source of truth) instead of `visibleNodes` for initial position.
                    // This prevents double-offsetting when `visibleNodes` has visual transforms (like Y-shift for hidden IDs).
                    const n = nodes.find(x => x.ID === id); 
                    return { id, x: n?.X || 0, y: n?.Y || 0 };
                })
            }
            });
        }
      }
      e.stopPropagation();
      return;
    }
    
    for (const item of calculatedRoleLayout) {
        const startX = item.level * INDENT;
        const width = item.hasChildren ? INDENT : (headerTotalWidth - startX);
        
        if (svgP.x >= startX && svgP.x <= startX + width && svgP.y >= item.y && svgP.y <= item.y + item.totalHeight) {
             onSelectionChange([item.role.ID], []);
             setDragState({
                type: 'ROLE_HEADER',
                targetId: item.role.ID,
                startX: svgP.x,
                startY: svgP.y
             });
             e.stopPropagation(); return;
        }
    }

    onBackgroundClick(e, svgP.x, svgP.y);
    if (!toolMode.startsWith('CREATE')) {
         setDragState({
            type: 'SELECTION_BOX',
            startX: svgP.x,
            startY: svgP.y,
            currentX: svgP.x,
            currentY: svgP.y
        });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragState.type) return;
    const svgP = getSVGPoint(e);
    const dx = svgP.x - dragState.startX;
    const dy = svgP.y - dragState.startY;

    if (dragState.type === 'NODE' && dragState.initialData) {
      const updates = dragState.initialData.nodes.map((item: any) => ({
          id: item.id,
          x: item.x + dx,
          y: item.y + dy
      }));
      onNodesMove(updates);
    } else if (dragState.type === 'DIVISION_HEADER' && dragState.targetId) {
        const { headerX, headerY } = dragState.initialData;
        const newHeaderX = headerX + dx;
        const newHeaderY = headerY + dy;
        onUpdateNode(dragState.targetId, { HEADER_X: newHeaderX, HEADER_Y: newHeaderY });
    } else if (dragState.type === 'DIVISION_HEADER_RESIZE' && dragState.targetId) {
        const { x, y, width, height } = dragState.initialData;
        let nx = x, ny = y, nw = width, nh = height;
        const h = dragState.handleType;
        
        if (h?.includes('e')) nw = Math.max(20, width + dx);
        if (h?.includes('s')) nh = Math.max(20, height + dy);
        if (h?.includes('w')) { nx = x + dx; nw = Math.max(20, width - dx); }
        if (h?.includes('n')) { ny = y + dy; nh = Math.max(20, height - dy); }
        
        onUpdateNode(dragState.targetId, { HEADER_X: nx, HEADER_Y: ny, HEADER_WIDTH: nw, HEADER_HEIGHT: nh });
    } else if (dragState.type === 'RESIZE' && dragState.targetId) {
        const { x, y, width, height } = dragState.initialData;
        let nx = x, ny = y, nw = width, nh = height;
        const h = dragState.handleType;

        // Determine min width and height based on node type
        const resizingNode = visibleNodes.find(n => n.ID === dragState.targetId);
        const isUnitProcessWithId = resizingNode?.TYPE === NodeType.UNIT_PROCESS && resizingNode?.PROCESS_ID;
        
        const minWidth = resizingNode?.TYPE === NodeType.UNIT_PROCESS ? 40 : 20;
        const minHeight = isUnitProcessWithId ? 40 : 20;

        if (h?.includes('e')) nw = Math.max(minWidth, width + dx);
        if (h?.includes('s')) nh = Math.max(minHeight, height + dy);
        
        if (h?.includes('w')) { 
            const rawWidth = width - dx;
            if (rawWidth < minWidth) {
                nw = minWidth;
                nx = x + (width - minWidth);
            } else {
                nw = rawWidth;
                nx = x + dx;
            }
        }
        
        if (h?.includes('n')) { 
            const rawHeight = height - dy;
            if (rawHeight < minHeight) {
                nh = minHeight;
                ny = y + (height - minHeight);
            } else {
                nh = rawHeight;
                ny = y + dy;
            }
        }

        onNodeResize(dragState.targetId, nx, ny, nw, nh);
    } else if (dragState.type === 'ROLE_BORDER' && dragState.targetId) {
      const newHeight = Math.max(50, dragState.initialData.height + dy);
      onRoleResize(dragState.targetId, newHeight);
    } else if (dragState.type === 'PHASE_BORDER' && dragState.targetId) {
      const newWidth = Math.max(50, dragState.initialData.width + dx);
      onPhaseResize(dragState.targetId, newWidth);
    } else if (dragState.type === 'PHASE_HEIGHT') {
      const newHeight = Math.max(30, dragState.initialData.height + dy);
      onPhaseHeightChange(newHeight);
    } else if (dragState.type === 'CONNECTING' || dragState.type === 'SELECTION_BOX') {
      setDragState(prev => ({ ...prev, currentX: svgP.x, currentY: svgP.y }));
    } else if (dragState.type === 'LINK_ANCHOR' && dragState.targetId) {
       const link = visibleLinks.find(l => l.ID === dragState.targetId);
       if (link) {
           const nodeId = dragState.handleType === 'source' ? link.SOURCE_ID : link.TARGET_ID;
           const node = visibleNodes.find(n => n.ID === nodeId);
           if (node) {
               const relativePos = getNearestPerimeterPoint(node, svgP.x, svgP.y);
               const updates = dragState.handleType === 'source' ? { SOURCE_ANCHOR: relativePos } : { TARGET_ANCHOR: relativePos };
               onUpdateLink(link.ID, updates);
           }
       }
    } else if (dragState.type === 'LINK_SEGMENT' && dragState.targetId) {
        const delta = dragState.handleType === 'vertical' ? dx : dy;
        const newValue = dragState.initialData.startValue + delta;
        const link = visibleLinks.find(l => l.ID === dragState.targetId);
        
        if (link) {
            if (link.TYPE === LinkType.STRAIGHT) {
                 const source = visibleNodes.find(n => n.ID === link.SOURCE_ID);
                 const target = visibleNodes.find(n => n.ID === link.TARGET_ID);
                 if (source && target) {
                     const newAbsValue = newValue; 

                     if (dragState.handleType === 'vertical') {
                         const newSrcX = (newAbsValue - source.X) / source.WIDTH;
                         const newTgtX = (newAbsValue - target.X) / target.WIDTH;
                         
                         const currentSrcY = link.SOURCE_ANCHOR ? link.SOURCE_ANCHOR.Y : 0.5;
                         const currentTgtY = link.TARGET_ANCHOR ? link.TARGET_ANCHOR.Y : 0.5;

                         onUpdateLink(link.ID, {
                             SOURCE_ANCHOR: { X: newSrcX, Y: currentSrcY },
                             TARGET_ANCHOR: { X: newTgtX, Y: currentTgtY }
                         });
                     } else {
                         const newSrcY = (newAbsValue - source.Y) / source.HEIGHT;
                         const newTgtY = (newAbsValue - target.Y) / target.HEIGHT;
                         
                         const currentSrcX = link.SOURCE_ANCHOR ? link.SOURCE_ANCHOR.X : 0.5;
                         const currentTgtX = link.TARGET_ANCHOR ? link.TARGET_ANCHOR.X : 0.5;

                         onUpdateLink(link.ID, {
                             SOURCE_ANCHOR: { X: currentSrcX, Y: newSrcY },
                             TARGET_ANCHOR: { X: currentTgtX, Y: newTgtY }
                         });
                     }
                 }
                 return;
            }

            const index = dragState.initialData.handleIndex || 0;
            const currentPoints = [...(link.CONTROL_POINTS || [])];
            currentPoints[index] = newValue;
            onUpdateLink(dragState.targetId, { CONTROL_POINTS: currentPoints });
        }
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    const svgP = getSVGPoint(e);

    if (dragState.type === 'CONNECTING') {
        const allConnectableNodes = [...standardNodes, ...divisionNodes];
        const targetNode = allConnectableNodes.find(n => {
           if (n.TYPE === NodeType.GROUP_DIVISION) {
               return isPointOnRectBorder(svgP.x, svgP.y, { X: n.X, Y: n.Y, WIDTH: n.WIDTH, HEIGHT: n.HEIGHT }, 20);
           }
           return isPointInRect(svgP.x, svgP.y, { X: n.X, Y: n.Y, WIDTH: n.WIDTH, HEIGHT: n.HEIGHT });
        });

        if (targetNode && targetNode.ID !== dragState.targetId) {
          onAddLink(dragState.targetId!, targetNode.ID);
        }
    } else if (dragState.type === 'SELECTION_BOX') {
        const x = Math.min(dragState.startX, dragState.currentX || 0);
        const y = Math.min(dragState.startY, dragState.currentY || 0);
        const w = Math.abs((dragState.currentX || 0) - dragState.startX);
        const h = Math.abs((dragState.currentY || 0) - dragState.startY);
        
        const containedNodes = standardNodes.filter(n => 
            n.X >= x && n.X + n.WIDTH <= x + w &&
            n.Y >= y && n.Y + n.HEIGHT <= y + h
        );
        
        let newSelection = new Set(selectedNodeIds);
        if (!e.ctrlKey) newSelection.clear();
        containedNodes.forEach(n => newSelection.add(n.ID));
        onSelectionChange(Array.from(newSelection), []);
    } else if (dragState.type === 'ROLE_HEADER' && dragState.targetId) {
         for (const item of calculatedRoleLayout) {
             if (svgP.y >= item.y && svgP.y <= item.y + item.totalHeight) {
                 if (item.role.ID !== dragState.targetId) {
                     onRoleReorder(dragState.targetId, item.role.ID);
                 }
                 break;
             }
         }
    }
    
    setDragState({ type: null, startX: 0, startY: 0 });
  };

  const handleDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
      e.preventDefault();
      const data = e.dataTransfer.getData('application/react-flow-node');
      if (data && onDropNode) {
          try {
              const nodeData = JSON.parse(data);
              const svgP = getSVGPoint(e);
              onDropNode(nodeData, svgP.x, svgP.y);
          } catch (err) {
              console.error('Failed to parse dropped node data', err);
          }
      }
  };


  const handleContextMenu = (e: React.MouseEvent, type: 'CANVAS' | 'NODE' | 'LINK' | 'ROLE', id?: string) => {
    e.preventDefault();
    e.stopPropagation();
    const svgP = getSVGPoint(e);
    onContextMenu({
      visible: true,
      x: e.clientX,
      y: e.clientY,
      svgX: svgP.x,
      svgY: svgP.y,
      targetType: type,
      targetId: id
    });
  };

  const renderHorizontalRuler = () => {
    const elements = [];
    for (let i = 0; i <= canvasWidth; i += CM_PIXELS) {
        const x = i;
        elements.push(<line key={`maj-${i}`} x1={x} y1={10} x2={x} y2={RULER_SIZE} stroke="#9ca3af" strokeWidth={1} />);
        elements.push(<text key={`txt-${i}`} x={x + 2} y={8} fontSize={9} fill="#6b7280" className="select-none">{Math.round(i/CM_PIXELS)}</text>);
        
        for (let j = 1; j < 10; j++) {
            const mx = x + (j * CM_PIXELS / 10);
            if (mx > canvasWidth) break;
            const h = j === 5 ? 8 : 4;
            const yStart = RULER_SIZE - h;
            elements.push(<line key={`min-${i}-${j}`} x1={mx} y1={yStart} x2={mx} y2={RULER_SIZE} stroke="#d1d5db" strokeWidth={1} />);
        }
    }
    return (
        <svg width={canvasWidth} height={RULER_SIZE} className="bg-gray-50 border-b border-gray-300 display-block">
             {elements}
        </svg>
    );
  };

  const renderVerticalRuler = () => {
    const elements = [];
    for (let i = 0; i <= canvasHeight; i += CM_PIXELS) {
        const y = i;
        elements.push(<line key={`maj-${i}`} x1={10} y1={y} x2={RULER_SIZE} y2={y} stroke="#9ca3af" strokeWidth={1} />);
        elements.push(
            <text key={`txt-${i}`} x={2} y={y - 2} fontSize={9} fill="#6b7280" className="select-none" transform={`rotate(-90, 8, ${y})`}>
                {Math.round(i/CM_PIXELS)}
            </text>
        );

        for (let j = 1; j < 10; j++) {
            const my = y + (j * CM_PIXELS / 10);
            if (my > canvasHeight) break;
            const w = j === 5 ? 8 : 4;
            const xStart = RULER_SIZE - w;
            elements.push(<line key={`min-${i}-${j}`} x1={xStart} y1={my} x2={RULER_SIZE} y2={my} stroke="#d1d5db" strokeWidth={1} />);
        }
    }
    return (
        <svg width={RULER_SIZE} height={canvasHeight} className="bg-gray-50 border-r border-gray-300 display-block">
            {elements}
        </svg>
    );
  };

  const horizontalRuler = renderHorizontalRuler();
  const verticalRuler = renderVerticalRuler();

  /** Renders phase headers and hover-revealed width resize handles. */
  const renderPhases = () => {
    if (phases.length === 0) return null;

    const maxLevel = calculatedRoleLayout.reduce((max, item) => Math.max(max, item.level), 0);
    const INDENT = 20;
    const HEADER_BASE_WIDTH = 40;
    const roleHeaderWidth = (maxLevel * INDENT) + HEADER_BASE_WIDTH;
    
    let cumulativeX = roleHeaderWidth;
    const headerHeight = currentPhaseHeight;

    const ARROW_DEPTH = 20;

    return (
        <g className="phases-layer">
            {phases.map(phase => {
                const x = cumulativeX;
                const width = phase.WIDTH;
                const isPhaseResizing = dragState.type === 'PHASE_BORDER' && dragState.targetId === phase.ID;
                cumulativeX += width;
                
                const yTop = 2;
                const yBottom = headerHeight - 2;
                const yMid = headerHeight / 2;
                const xStart = x;
                const xShoulder = x + width - ARROW_DEPTH;
                const xTip = x + width;

                const pathD = `
                    M ${xStart} ${yTop}
                    L ${xShoulder} ${yTop}
                    L ${xTip} ${yMid}
                    L ${xShoulder} ${yBottom}
                    L ${xStart} ${yBottom}
                    Z
                `;

                return (
                    <g 
                        key={phase.ID} 
                        transform={`translate(0, 0)`}
                        onDoubleClick={(e) => {
                            e.stopPropagation();
                            onDoubleClickHandler('PHASE', phase.ID);
                        }}
                    >
                        <path 
                            d={pathD}
                            fill={phase.COLOR || "#f3f4f6"} 
                            stroke="#d1d5db"
                            strokeWidth="1"
                        />
                         <text 
                             x={x + width / 2} 
                             y={headerHeight / 2} 
                             dy={4}
                             fill="#374151"
                             textAnchor="middle"
                             style={{ ...BASE_TEXT_STYLE, fontSize: '14px', fontWeight: 'bold' }}
                             className="select-none"
                         >
                            {phase.NAME}
                        </text>
                         <g
                             className="group cursor-col-resize"
                             onMouseDown={(e) => {
                                 const svgP = getSVGPoint(e);
                                 setDragState({
                                    type: 'PHASE_BORDER',
                                    targetId: phase.ID,
                                    startX: svgP.x,
                                    startY: svgP.y,
                                    initialData: { width: phase.WIDTH }
                                });
                                e.stopPropagation();
                             }}
                         >
                             <rect x={x + width - 5} y={0} width={10} height={headerHeight} fill="transparent" />
                             <g
                                 transform={`translate(${x + width}, ${headerHeight / 2})`}
                                 className={`transition-opacity ${isPhaseResizing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                                 data-testid={`phase-width-resizer-${phase.ID}`}
                             >
                                 <rect x={-5} y={-14} width={10} height={28} rx={5} fill="white" stroke="#94a3b8" strokeWidth={1} className="group-hover:stroke-blue-500 shadow-sm" />
                                 <line x1={-2} y1={-6} x2={-2} y2={6} stroke="#cbd5e1" strokeWidth={1} className="group-hover:stroke-blue-400" />
                                 <line x1={2} y1={-6} x2={2} y2={6} stroke="#cbd5e1" strokeWidth={1} className="group-hover:stroke-blue-400" />
                             </g>
                         </g>
                    </g>
                );
            })}
        </g>
    );
  };

  const renderPhaseSeparators = () => {
    if (!phases.length || !showPhaseSeparators) return null;

    const maxLevel = calculatedRoleLayout.reduce((max, item) => Math.max(max, item.level), 0);
    const INDENT = 20;
    const HEADER_BASE_WIDTH = 40;
    const roleHeaderWidth = (maxLevel * INDENT) + HEADER_BASE_WIDTH;
    let cumulativeX = roleHeaderWidth;

    return (
        <g className="phase-separators pointer-events-none">
            {phases.map((phase) => {
                cumulativeX += phase.WIDTH;
                return (
                    <line
                        key={`sep-${phase.ID}`}
                        x1={cumulativeX}
                        y1={0}
                        x2={cumulativeX}
                        y2={3000} 
                        stroke="#e5e7eb"
                        strokeWidth={1}
                        strokeDasharray="5,5"
                    />
                );
            })}
        </g>
    );
  };

  const renderRoles = () => {
    const maxLevel = calculatedRoleLayout.reduce((max, item) => Math.max(max, item.level), 0);
    const INDENT = 20;
    const HEADER_BASE_WIDTH = 40;
    const headerTotalWidth = (maxLevel * INDENT) + HEADER_BASE_WIDTH;

    return calculatedRoleLayout.map((item) => {
      const { role, y, totalHeight, level, hasChildren } = item;
      const isSelected = selectedNodeIds.has(role.ID);
      
      const headerX = level * INDENT;
      const headerWidth = hasChildren ? INDENT : (headerTotalWidth - headerX);

      return (
        <g 
            key={role.ID} 
            transform={`translate(0, ${y})`}
            onContextMenu={(e) => handleContextMenu(e, 'ROLE', role.ID)}
        >
          <rect 
            x={headerTotalWidth}
            width={`calc(100% - ${headerTotalWidth}px)`}
            height={totalHeight} 
            fill="none" 
            stroke="#e5e7eb"
            pointerEvents="visible" 
          />
          
          <rect 
            x={headerX}
            width={headerWidth} 
            height={totalHeight}
            fill={isSelected ? '#dbeafe' : (role.COLOR || "#f3f4f6")}
            className="cursor-grab active:cursor-grabbing hover:brightness-95 transition-all" 
            stroke="#e5e7eb"
             onMouseDown={(e) => {
                 onSelectionChange([role.ID], []);
                 setDragState({ type: 'ROLE_HEADER', targetId: role.ID, startX: e.clientX, startY: e.clientY });
                 e.stopPropagation();
             }}
             onDoubleClick={(e) => {
                 e.stopPropagation();
                 onDoubleClickHandler('ROLE', role.ID);
             }}
          />
          
          <text 
             x={headerX + headerWidth / 2} 
             y={totalHeight / 2} 
             fill={role.TEXT_COLOR || "#4b5563"}
             textAnchor="middle"
             style={{ ...BASE_TEXT_STYLE, fontWeight: 'bold', writingMode: 'vertical-rl', textOrientation: 'mixed' }}
             className="select-none pointer-events-none"
          >
            {role.NAME}
          </text>
        </g>
      );
    });
  };

  /** Renders one process object with its persisted border pattern and thickness. */
  const renderNode = (node: NodeData) => {
    const isSelected = selectedNodeIds.has(node.ID);
    const borderWidth = getNodeBorderWidth(node);
    const commonProps = {
      stroke: isSelected ? '#2563eb' : (node.BORDER_COLOR || '#374151'),
      strokeWidth: borderWidth,
      strokeDasharray: getStrokeDashArray(node.BORDER_STYLE),
      strokeLinecap: 'round' as const,
      fill: node.BACKGROUND_COLOR || 'white',
      fillOpacity: node.FILL_OPACITY ?? 1,
      className: "cursor-move transition-colors duration-200" 
    };

    let shape;
    let textContent;
    const textColor = node.TEXT_COLOR || '#1f2937';

    // Inline style for text content
    const textStyle: React.CSSProperties = {
        ...BASE_TEXT_STYLE,
        fontWeight: 500, // font-medium
        color: textColor
    };

    if (node.TYPE === NodeType.UNIT_PROCESS) {
        if (node.PROCESS_ID) {
            if (hideProcessIds) {
                 shape = (
                    <g>
                        <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} />
                    </g>
                );
                textContent = (
                    <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
                        <div style={{ ...FLEX_CENTER_STYLE, padding: '4px' }}>
                            <span style={textStyle}>{node.LABEL}</span>
                        </div>
                    </foreignObject>
                );
            } else {
                const headerHeight = 20;
                const bodyHeight = node.HEIGHT - headerHeight;
                
                shape = (
                    <g>
                        <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} />
                        <line x1={0} y1={headerHeight} x2={node.WIDTH} y2={headerHeight} stroke={commonProps.stroke} strokeWidth={1} />
                    </g>
                );
                textContent = (
                    <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
                        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ height: `${headerHeight}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 'bold', color: '#4b5563', backgroundColor: 'rgba(249, 250, 251, 0.5)', borderTopLeftRadius: '4px', borderTopRightRadius: '4px', fontFamily: FONT_FAMILY }}>
                                {node.PROCESS_ID}
                            </div>
                            <div style={{ height: `${bodyHeight}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px', textAlign: 'center', overflow: 'hidden' }}>
                                <span style={textStyle}>{node.LABEL}</span>
                            </div>
                        </div>
                    </foreignObject>
                );
            }
        } else {
            shape = (
                <g>
                    <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} />
                </g>
            );
            textContent = (
                 <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
                    <div style={{ ...FLEX_CENTER_STYLE, padding: '4px' }}>
                        <span style={textStyle}>{node.LABEL}</span>
                    </div>
                </foreignObject>
            );
        }
    } else if (node.TYPE === NodeType.GROUP_PROCESS) {
         shape = (
            <g>
                <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} fill={node.BACKGROUND_COLOR || '#f3f4f6'} />
                
                <g 
                    transform={`translate(${node.WIDTH - 24}, ${node.HEIGHT / 2 - 10})`}
                    onClick={(e) => {
                        e.stopPropagation();
                        onNavigate(node.ID);
                    }}
                    className="cursor-pointer hover:opacity-80"
                >
                     <circle cx="12" cy="10" r="9" fill="white" stroke={node.BORDER_COLOR || '#9ca3af'} strokeWidth="1" />
                     <path d="M7 10h10 M12 5v10" stroke="#374151" strokeWidth={2} strokeLinecap="round" />
                </g>
            </g>
         );
         textContent = (
             <foreignObject width={node.WIDTH - 30} height={node.HEIGHT} className="pointer-events-none">
                 <div style={{ ...FLEX_CENTER_STYLE, padding: '8px' }}>
                    <span style={textStyle}>{node.LABEL}</span>
                 </div>
             </foreignObject>
         );
    } else if (node.TYPE === NodeType.DECISION) {
      shape = (
        <polygon 
          points={`${node.WIDTH/2},0 ${node.WIDTH},${node.HEIGHT/2} ${node.WIDTH/2},${node.HEIGHT} 0,${node.HEIGHT/2}`}
          {...commonProps}
          fill={node.BACKGROUND_COLOR || '#ffffff'}
        />
      );
      textContent = (
         <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
             <div style={{ ...FLEX_CENTER_STYLE, padding: '16px' }}>
                 <span style={textStyle}>{node.LABEL}</span>
             </div>
         </foreignObject>
      );
    } else if (node.TYPE === NodeType.TEXT_INPUT) {
        const rx = node.NODE_SHAPE === 'ROUNDED' ? 12 : 0;
        
        const isNone = node.NODE_SHAPE === 'NONE';
        const stroke = isNone ? 'transparent' : (isSelected ? '#2563eb' : (node.BORDER_COLOR || 'transparent'));
        const strokeWidth = isNone || node.BORDER_COLOR === 'transparent' ? 0 : borderWidth;

        shape = (
            <rect 
                width={node.WIDTH} 
                height={node.HEIGHT}
                rx={rx}
                {...commonProps}
                fill={node.BACKGROUND_COLOR || 'transparent'} 
                fillOpacity={node.FILL_OPACITY ?? 1}
                stroke={stroke}
                strokeWidth={strokeWidth}
            />
        );
        textContent = (
             <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
                 <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', padding: '8px', textAlign: 'left', overflow: 'hidden' }}>
                    <span style={textStyle}>{node.LABEL}</span>
                 </div>
             </foreignObject>
        );
    } else if (node.TYPE === NodeType.TEXT_OUTPUT) {
        const w = node.WIDTH;
        const h = node.HEIGHT;
        const waveHeight = 10;
        const pathD = `
          M 0 0 
          L ${w} 0 
          L ${w} ${h - waveHeight} 
          Q ${w * 0.75} ${h + waveHeight/2} ${w * 0.5} ${h - waveHeight} 
          T 0 ${h - waveHeight} 
          Z
        `;
        
        shape = (
            <path 
                d={pathD}
                {...commonProps}
                fill={node.BACKGROUND_COLOR || '#ffffff'}
            />
        );
        textContent = (
             <foreignObject width={node.WIDTH} height={node.HEIGHT - waveHeight} className="pointer-events-none">
                 <div style={{ ...FLEX_CENTER_STYLE, padding: '8px' }}>
                    <span style={textStyle}>{node.LABEL}</span>
                 </div>
             </foreignObject>
        );
    } else if (node.TYPE === NodeType.GROUP_DIVISION) {
       const headerX = node.HEADER_X ?? 5;
       const headerY = node.HEADER_Y ?? 15;
       const headerW = node.HEADER_WIDTH ?? DEFAULT_HEADER_W;
       const headerH = node.HEADER_HEIGHT ?? DEFAULT_HEADER_H;
       
       const isRounded = node.HEADER_SHAPE !== 'RECT'; 
       const headerFill = node.HEADER_COLOR || 'transparent';
       const headerStroke = node.HEADER_BORDER_COLOR || 'transparent';
       const headerTextCol = node.HEADER_TEXT_COLOR || textColor;
       
       shape = (
        <g>
            <rect 
              width={node.WIDTH} height={node.HEIGHT} 
              {...commonProps}
              fill={node.BACKGROUND_COLOR || 'transparent'} 
              fillOpacity={node.FILL_OPACITY ?? 1}
              strokeDasharray={getStrokeDashArray(node.BORDER_STYLE)}
              stroke={isSelected ? '#2563eb' : (node.BORDER_COLOR || '#9ca3af')}
            />
            
            <g 
                transform={`translate(${headerX}, ${headerY})`}
                className="cursor-move"
                onMouseDown={(e) => {
                    const svgP = getSVGPoint(e);
                    setDragState({
                        type: 'DIVISION_HEADER',
                        targetId: node.ID,
                        startX: svgP.x,
                        startY: svgP.y,
                        initialData: { headerX, headerY }
                    });
                    e.stopPropagation();
                }}
            >
                <rect 
                    width={headerW} 
                    height={headerH} 
                    rx={isRounded ? 12 : 0} 
                    fill={headerFill}
                    stroke={headerStroke}
                    strokeWidth={1}
                />
                <foreignObject width={headerW} height={headerH} className="pointer-events-none">
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 'bold', lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: headerTextCol, fontFamily: FONT_FAMILY }}>{node.LABEL}</span>
                    </div>
                </foreignObject>
            </g>
        </g>
      );
      textContent = null;
    } else if (node.TYPE === NodeType.HELP) {
       if (node.HELP_VISIBLE) {
           shape = (
            <g>
                <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} fill={node.BACKGROUND_COLOR || "#eff6ff"} stroke={isSelected ? '#2563eb' : (node.BORDER_COLOR || "#60a5fa")} />
                <foreignObject width={node.WIDTH} height={node.HEIGHT}>
                    <div style={{ padding: '8px', fontSize: '12px', overflow: 'auto', height: '100%', color: textColor || '#1e40af', fontFamily: FONT_FAMILY }}>
                        <span style={{ fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Help</span>
                        {node.DESCRIPTION || 'No description'}
                    </div>
                </foreignObject>
            </g>
           );
       } else {
           const radius = Math.min(node.WIDTH, node.HEIGHT) / 2;
           shape = (
               <g>
                   <circle cx={node.WIDTH/2} cy={node.HEIGHT/2} r={radius} {...commonProps} fill={node.BACKGROUND_COLOR || "#dbeafe"} stroke={isSelected ? '#2563eb' : (node.BORDER_COLOR || "#2563eb")} />
                   <text x={node.WIDTH/2} y={node.HEIGHT/2} dy={radius * 0.3} textAnchor="middle" style={{ fontSize: radius, fontWeight: 'bold', fontFamily: FONT_FAMILY }} fill={textColor || "#2563eb"}>?</text>
               </g>
           );
       }
    } else if (node.TYPE === NodeType.START) {
        shape = (
            <g>
                <circle 
                    cx={node.WIDTH/2} cy={node.HEIGHT/2} 
                    r={Math.min(node.WIDTH, node.HEIGHT)/2} 
                    {...commonProps} 
                    stroke={isSelected ? '#2563eb' : (node.BORDER_COLOR || '#166534')} 
                />
            </g>
        );
         textContent = <text x={node.WIDTH/2} y={node.HEIGHT/2} dy="4" textAnchor="middle" style={{ ...BASE_TEXT_STYLE, fontWeight: 'bold', fontSize: '13px' }} className="pointer-events-none" fill={textColor}>▶</text>;
    } else if (node.TYPE === NodeType.END) {
        shape = (
            <g>
                <circle 
                    cx={node.WIDTH/2} cy={node.HEIGHT/2} 
                    r={Math.min(node.WIDTH, node.HEIGHT)/2} 
                    {...commonProps} 
                    fill={node.BACKGROUND_COLOR || '#fee2e2'} 
                    stroke={isSelected ? '#2563eb' : (node.BORDER_COLOR || '#991b1b')}
                />
            </g>
        );
         textContent = <text x={node.WIDTH/2} y={node.HEIGHT/2} dy="4" textAnchor="middle" style={{ ...BASE_TEXT_STYLE, fontWeight: 'bold', fontSize: '13px' }} className="pointer-events-none" fill={textColor}>■</text>;
    } else {
      shape = <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} fill={node.BACKGROUND_COLOR || 'white'} />;
      textContent = (
           <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
             <div style={{ ...FLEX_CENTER_STYLE, padding: '8px' }}>
                <span style={textStyle}>{node.LABEL}</span>
             </div>
           </foreignObject>
        );
    }

    // Determine if the node should be clickable (as a link)
    // Only Unit Processes with URL, when IDs are hidden (Viewer mode mainly)
    const isClickable = hideProcessIds && node.URL && node.TYPE === NodeType.UNIT_PROCESS;
    
    const nodeContent = (
      <>
        {shape}
        {textContent}
      </>
    );

    return (
      <g 
        key={node.ID} 
        data-testid={`process-node-${node.ID}`}
        transform={`translate(${node.X}, ${node.Y})`}
        onDoubleClick={(e) => { e.stopPropagation(); onDoubleClickHandler('NODE', node.ID); }}
        onContextMenu={(e) => handleContextMenu(e, 'NODE', node.ID)}
        onClick={(e) => {
            // For the editor experience, allow normal selection.
            // Click propagation for link is handled by the <a> tag itself.
        }}
        className={isClickable ? "cursor-pointer" : ""}
      >
        {isClickable ? (
            <a href={node.URL} target="_blank" rel="noopener noreferrer">
                {nodeContent}
            </a>
        ) : (
            nodeContent
        )}
      </g>
    );
  };

  /** Renders one connector with its persisted line pattern and thickness. */
  const renderLink = (link: LinkData) => {
    const layout = linkLayouts[link.ID];
    if (!layout) return null;

    const { path: basicPath, points } = layout;
    const isSelected = selectedLinkIds.has(link.ID);

    const otherPaths = visibleLinks
        .filter(l => l.ID !== link.ID)
        .map(l => linkLayouts[l.ID]?.path)
        .filter(p => p !== undefined) as string[];

    const finalPath = generatePathWithJumps(points, otherPaths);
    const d = finalPath || basicPath;

    return (
      <g 
        key={link.ID} 
        onClick={(e) => { e.stopPropagation(); onSelectionChange([], [link.ID]); }}
        onDoubleClick={(e) => { e.stopPropagation(); onDoubleClickHandler('LINK', link.ID); }}
        onContextMenu={(e) => handleContextMenu(e, 'LINK', link.ID)}
        className="group cursor-pointer"
      >
        <path d={d} stroke="transparent" strokeWidth="12" fill="none" />
        
        <path 
          data-testid={`link-stroke-${link.ID}`}
          d={d} 
          stroke={isSelected ? '#2563eb' : link.COLOR} 
          strokeWidth={link.LINE_WIDTH ?? 1}
          fill="none"
          strokeDasharray={getStrokeDashArray(link.STYLE)}
          strokeLinecap="round"
          markerEnd={`url(#marker-${link.END_MARKER}-${isSelected ? 'selected' : 'normal'}-${link.COLOR.replace('#','')})`}
          markerStart={link.START_MARKER !== 'NONE' ? `url(#marker-${link.START_MARKER}-${isSelected ? 'selected' : 'normal'}-${link.COLOR.replace('#','')})` : undefined}
        />
        
        {link.LABEL && (
           <text style={{ ...BASE_TEXT_STYLE, fontSize: '12px', fontWeight: 500 }} fill="#4b5563" textAnchor="middle">
             <textPath href={`#path-${link.ID}`} startOffset="50%">
                {link.LABEL}
             </textPath>
           </text>
        )}
        <path id={`path-${link.ID}`} d={d} fill="none" stroke="none" />
      </g>
    );
  };

  /** Renders selection controls and hover-revealed phase/role resize handles. */
  const renderOverlays = () => {
    // ... Copy from original, no logic changes needed here ...
    const maxLevel = calculatedRoleLayout.reduce((max, item) => Math.max(max, item.level), 0);
    const INDENT = 20;
    const HEADER_BASE_WIDTH = 40;
    const roleHeaderWidth = (maxLevel * INDENT) + HEADER_BASE_WIDTH;

    return (
        <g className="overlays-layer">
            {phases.length > 0 && (() => {
                 const totalPhaseWidth = phases.reduce((acc, p) => acc + p.WIDTH, 0);
                 const resizeHandleCenterX = roleHeaderWidth + 24;
                 const headerHeight = currentPhaseHeight;
                 const isPhaseHeightResizing = dragState.type === 'PHASE_HEIGHT';
                 return (
                     <g 
                        className="cursor-ns-resize group"
                        onMouseDown={(e) => {
                            const svgP = getSVGPoint(e);
                             setDragState({
                                type: 'PHASE_HEIGHT',
                                startX: svgP.x,
                                startY: svgP.y,
                                initialData: { height: currentPhaseHeight }
                            });
                            e.stopPropagation();
                        }}
                    >
                         <rect 
                            x={roleHeaderWidth} 
                            y={headerHeight - 4} 
                            width={Math.max(3000, totalPhaseWidth)} 
                            height={8} 
                            fill="transparent"
                         />
                         <line 
                            x1={roleHeaderWidth} 
                            y1={headerHeight} 
                            x2={Math.max(3000, roleHeaderWidth + totalPhaseWidth)} 
                            y2={headerHeight} 
                            stroke={isPhaseHeightResizing ? '#93c5fd' : 'transparent'}
                            strokeWidth={2}
                            strokeDasharray="4 2"
                            className="group-hover:stroke-blue-200 transition-colors pointer-events-none"
                         />
                          
                         <g
                            transform={`translate(${resizeHandleCenterX}, ${headerHeight})`}
                            className={`transition-opacity ${isPhaseHeightResizing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                            data-testid="phase-height-resizer"
                         >
                            <rect x={-14} y={-5} width={28} height={10} rx={5} fill="white" stroke="#94a3b8" strokeWidth={1} className="group-hover:stroke-blue-500 shadow-sm" />
                            <line x1={-6} y1={-2} x2={6} y2={-2} stroke="#cbd5e1" strokeWidth={1} className="group-hover:stroke-blue-400" />
                            <line x1={-6} y1={2} x2={6} y2={2} stroke="#cbd5e1" strokeWidth={1} className="group-hover:stroke-blue-400" />
                         </g>
                    </g>
                 );
            })()}

            {Array.from(selectedNodeIds).map(nodeId => {
                const node = visibleNodes.find(n => n.ID === nodeId);
                if (!node || node.TYPE === NodeType.START || node.TYPE === NodeType.END) return null;
                const handles: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
                
                const divisionHeaderHandles = (node.TYPE === NodeType.GROUP_DIVISION) ? (
                    <g key={`div-header-resize-${nodeId}`}>
                        {handles.map(h => {
                             const hRect = getAbsHeaderRect(node);
                             const local = getLocalHandlePos(hRect.WIDTH, hRect.HEIGHT, h);
                             const absX = hRect.X + local.X;
                             const absY = hRect.Y + local.Y;
                             return (
                                <rect 
                                    key={`h-${h}`}
                                    x={absX - 3} y={absY - 3} width={6} height={6}
                                    fill="#f59e0b" stroke="white" strokeWidth={1} 
                                    className="cursor-pointer hover:fill-yellow-300"
                                />
                             );
                        })}
                    </g>
                ) : null;

                return (
                    <g key={`resize-${nodeId}`}>
                        {handles.map(h => {
                            const pos = getGlobalHandlePos(node, h);
                            return (
                                <rect 
                                    key={h}
                                    x={pos.X - 4} y={pos.Y - 4} width={8} height={8}
                                    fill="white" stroke="#2563eb" strokeWidth={1}
                                    className="cursor-pointer hover:fill-blue-100"
                                />
                            );
                        })}
                        {divisionHeaderHandles}
                    </g>
                );
            })}

            {Array.from(selectedLinkIds).map(linkId => {
                const link = visibleLinks.find(l => l.ID === linkId);
                const layout = linkLayouts[linkId];
                if (!link || !layout) return null;

                const startPos = layout.points[0];
                const endPos = layout.points[layout.points.length - 1];

                return (
                    <g key={`anchor-${linkId}`}>
                        {startPos && (
                            <circle cx={startPos.X} cy={startPos.Y} r={5} fill="#2563eb" stroke="white" strokeWidth={2} className="cursor-crosshair" />
                        )}
                        {endPos && (
                            <circle cx={endPos.X} cy={endPos.Y} r={5} fill="#2563eb" stroke="white" strokeWidth={2} className="cursor-crosshair" />
                        )}
                        {layout.segmentHandles?.map((h, idx) => (
                             <circle 
                                key={`seg-${idx}`}
                                cx={h.X} cy={h.Y} 
                                r={5} 
                                fill="#f59e0b" 
                                stroke="white" 
                                strokeWidth={2} 
                                className={h.isVertical ? "cursor-col-resize" : "cursor-row-resize"}
                             />
                        ))}
                    </g>
                );
            })}
            
            {calculatedRoleLayout.map((item) => {
                if (item.hasChildren) return null;
                const headerX = item.level * INDENT;
                const headerTotalWidth = (maxLevel * INDENT) + HEADER_BASE_WIDTH;
                const handleWidth = headerTotalWidth - headerX; 
                const isRoleResizing = dragState.type === 'ROLE_BORDER' && dragState.targetId === item.role.ID;
                
                return (
                    <g 
                        key={`role-resize-${item.role.ID}`}
                        className="cursor-ns-resize group"
                        transform={`translate(0, ${item.y + item.role.HEIGHT})`}
                        onMouseDown={(e) => {
                            const svgP = getSVGPoint(e);
                            if (svgP.x > headerTotalWidth) return;

                            setDragState({ 
                                type: 'ROLE_BORDER', 
                                targetId: item.role.ID, 
                                startX: svgP.x,
                                startY: svgP.y,
                                initialData: { height: item.role.HEIGHT } 
                            });
                            e.stopPropagation();
                        }}
                     >
                        <rect x={0} y={-5} width={headerTotalWidth} height={10} fill="transparent" />
                        
                        <line x1={headerTotalWidth} y1={0} x2="3000" y2={0} stroke="transparent" strokeDasharray="4 2" className="group-hover:stroke-blue-200 transition-colors pointer-events-none" />

                        <g transform={`translate(${headerX}, 0)`}>
                            <line x1={0} y1={0} x2={handleWidth} y2={0} stroke="#cbd5e1" strokeWidth="1" className="group-hover:stroke-blue-400 transition-colors" />
                            <g
                                transform={`translate(${handleWidth/2}, 0)`}
                                className={`transition-opacity ${isRoleResizing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                                data-testid={`role-resizer-${item.role.ID}`}
                            >
                                <rect x={-14} y={-5} width={28} height={10} rx={5} fill="white" stroke="#94a3b8" strokeWidth={1} className="group-hover:stroke-blue-500 shadow-sm" />
                                <line x1={-6} y1={-2} x2={6} y2={-2} stroke="#cbd5e1" strokeWidth={1} className="group-hover:stroke-blue-400" />
                                <line x1={-6} y1={2} x2={6} y2={2} stroke="#cbd5e1" strokeWidth={1} className="group-hover:stroke-blue-400" />
                            </g>
                        </g>
                    </g>
                );
            })}
        </g>
    );
  };

  const Defs = () => {
      const uniqueColors = Array.from(new Set(['#6b7280', '#2563eb', ...visibleLinks.map(l => l.COLOR)]));
      
      return (
        <defs>
            {uniqueColors.map(c => {
                const safeC = c.replace('#','');
                return (
                <React.Fragment key={c}>
                    <marker id={`marker-ARROW-normal-${safeC}`} markerWidth="7" markerHeight="7" viewBox="0 0 10 10" refX="10" refY="3" orient="auto" markerUnits="strokeWidth">
                        <polyline points="0,0 10,3 0,6" fill="none" stroke={c} strokeWidth="1.5" />
                    </marker>
                    <marker id={`marker-ARROW-selected-${safeC}`} markerWidth="7" markerHeight="7" viewBox="0 0 10 10" refX="10" refY="3" orient="auto" markerUnits="strokeWidth">
                        <polyline points="0,0 10,3 0,6" fill="none" stroke="#2563eb" strokeWidth="1.5" />
                    </marker>
                    
                    <marker id={`marker-TRIANGLE_FILLED-normal-${safeC}`} markerWidth="7" markerHeight="7" viewBox="0 0 10 10" refX="10" refY="3" orient="auto" markerUnits="strokeWidth">
                        <path d="M0,0 L0,6 L10,3 z" fill={c} />
                    </marker>
                    <marker id={`marker-TRIANGLE_FILLED-selected-${safeC}`} markerWidth="7" markerHeight="7" viewBox="0 0 10 10" refX="10" refY="3" orient="auto" markerUnits="strokeWidth">
                        <path d="M0,0 L0,6 L10,3 z" fill="#2563eb" />
                    </marker>

                    <marker id={`marker-TRIANGLE_EMPTY-normal-${safeC}`} markerWidth="7" markerHeight="7" viewBox="0 0 10 10" refX="10" refY="3" orient="auto" markerUnits="strokeWidth">
                        <path d="M0,0 L0,6 L10,3 z" fill="white" stroke={c} />
                    </marker>
                    <marker id={`marker-TRIANGLE_EMPTY-selected-${safeC}`} markerWidth="7" markerHeight="7" viewBox="0 0 10 10" refX="10" refY="3" orient="auto" markerUnits="strokeWidth">
                        <path d="M0,0 L0,6 L10,3 z" fill="white" stroke="#2563eb" />
                    </marker>

                    <marker id={`marker-CIRCLE-normal-${safeC}`} markerWidth="6" markerHeight="6" viewBox="0 0 8 8" refX="4" refY="4" orient="auto">
                        <circle cx="4" cy="4" r="3" fill={c} />
                    </marker>
                     <marker id={`marker-CIRCLE-selected-${safeC}`} markerWidth="6" markerHeight="6" viewBox="0 0 8 8" refX="4" refY="4" orient="auto">
                        <circle cx="4" cy="4" r="3" fill="#2563eb" />
                    </marker>
                </React.Fragment>
                );
            })}
        </defs>
      );
  };

  return (
    <div className="flex-1 h-full bg-white relative overflow-hidden flex flex-col">
      <div data-testid="canvas-breadcrumb" className="h-6 bg-gray-50 border-b border-gray-200 flex items-center justify-between px-3 text-[11px] text-gray-600 shrink-0">
        <div className="flex items-center min-w-0">
          <button className="flex items-center hover:text-blue-600 truncate" onClick={() => onNavigate(null)}>
            <Home size={12} className="mr-1 shrink-0" /> {mapName}
          </button>
          {viewStack.map((view, idx) => (
            <React.Fragment key={view.id}>
              <ChevronRight size={12} className="mx-1 text-gray-400 shrink-0" />
              <button 
                className={`hover:text-blue-600 truncate ${idx === viewStack.length -1 ? 'font-bold text-gray-800' : ''}`}
                onClick={() => onNavigate(view.id)}
              >
                {view.name}
              </button>
            </React.Fragment>
          ))}
        </div>
        <label className="ml-3 flex items-center gap-1.5 shrink-0" title="현재 Process Map의 용지 크기">
          <span className="font-semibold text-gray-500">용지</span>
          <select
            value={paperSize}
            onChange={(event) => onPaperSizeChange(event.target.value as PaperSize)}
            className="h-6 rounded border border-gray-300 bg-white px-1.5 text-[11px] font-semibold text-gray-700 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            aria-label="현재 Process Map 용지 크기"
          >
            {(Object.keys(PAPER_SIZES) as PaperSize[]).map((size) => (
              <option key={size} value={size}>{PAPER_SIZES[size].label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-col flex-1 overflow-hidden relative">
          
          <div data-testid="horizontal-ruler" className="flex flex-none h-[16px] bg-gray-50 border-b border-gray-300 z-10">
              <div className="w-[16px] h-[16px] bg-gray-100 border-r border-gray-300 shrink-0 z-20"></div>
              <div className="flex-1 overflow-hidden relative" ref={hRulerRef}>
                 {horizontalRuler}
              </div>
          </div>

          <div className="flex flex-1 overflow-hidden relative">
             <div className="w-[16px] bg-gray-50 border-r border-gray-300 shrink-0 overflow-hidden relative" ref={vRulerRef}>
                 {verticalRuler}
             </div>

             <div
                data-testid="canvas-scroll-area"
                className="flex-1 overflow-auto bg-gray-100 relative pb-2 pr-2" 
                ref={scrollContainerRef}
                onScroll={handleScroll}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
             >
                <svg 
                  id="process-map-svg"
                  ref={svgRef}
                   width={canvasWidth}
                   height={canvasHeight}
                   className="block overflow-visible bg-white shadow-sm"
                  onMouseDown={handleMouseDown}
                  onContextMenu={(e) => handleContextMenu(e, 'CANVAS')}
                  onDoubleClick={() => onDoubleClickHandler('MAP')}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                   style={{ fontFamily: FONT_FAMILY, width: canvasWidth, height: canvasHeight }}
                >
                  <Defs />
                  {renderPhases()}
                  {renderPhaseSeparators()}
                  <g className="roles-layer">{renderRoles()}</g>
                  <g className="divisions-layer">
                    {divisionNodes.map(renderNode)}
                  </g>
                  <g className="nodes-layer">
                    {standardNodes.map(renderNode)}
                  </g>
                  <g className="links-layer">
                    {visibleLinks.map((link, i) => renderLink(link))}
                    {dragState.type === 'CONNECTING' && dragState.currentX && (
                      <line 
                        x1={dragState.startX} y1={dragState.startY} 
                        x2={dragState.currentX} y2={dragState.currentY} 
                        stroke="#3b82f6" strokeWidth="2" strokeDasharray="4 4" 
                      />
                    )}
                  </g>
                  {renderOverlays()}
                  
                  {dragState.type === 'SELECTION_BOX' && dragState.currentX && (
                      <rect 
                        x={Math.min(dragState.startX, dragState.currentX)}
                        y={Math.min(dragState.startY, dragState.currentY)}
                        width={Math.abs(dragState.currentX - dragState.startX)}
                        height={Math.abs(dragState.currentY - dragState.startY)}
                        fill="rgba(59, 130, 246, 0.1)" 
                        stroke="#3b82f6" 
                        strokeWidth={1}
                      />
                  )}
                </svg>
             </div>
          </div>
      </div>
    </div>
  );
};
