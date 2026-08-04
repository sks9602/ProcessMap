
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  NodeData, LinkData, Role, NodeType, ContextMenuState, ToolMode, Coordinates, LineStyle, ResizeHandle, LinkType, Phase, PaperSize, MapNameStyle
} from '../types';
import { getLinkPathInfo, isPointInRect, isPointOnRectBorder, getNearestPerimeterPoint, getAbsoluteAnchor, generatePathWithJumps, SegmentHandle, getConnectionAnchorCandidates, snapNodeMoveToStraightLinks, UNIT_PROCESS_HEADER_HEIGHT } from '../utils/geometry';
import { ChevronRight, Home, HelpCircle, GripHorizontal, Minus, Plus, RefreshCw } from 'lucide-react';
import { DEFAULT_PHASE_HEIGHT } from '../constants';
import { getPaperDimensions, PAPER_SIZES } from '../paperSizes';
import { isRichTextEmpty, sanitizeRichText } from '../utils/richText';
import { getSafeNodeUrl } from '../utils/safeUrl';
import { getMapNameContentOffset, getMapNameStyle, getSnappedMapNameX } from '../utils/mapNameStyle';
import { resizeRectFromHandle } from '../utils/resize';

interface CanvasProps {
  mapName: string;
  mapNameStyle?: MapNameStyle;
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
  onCopyNodesForDrag?: (nodeIds: string[], deltaX: number, deltaY: number) => { id: string, x: number, y: number }[];
  onNodeResize: (id: string, x: number, y: number, width: number, height: number) => void;
  onRoleResize: (id: string, newHeight: number) => void;
  onRoleReorder: (draggedRoleId: string, targetRoleId: string) => void;
  onPhaseResize: (id: string, newWidth: number) => void;
  onPhaseHeightChange: (newHeight: number) => void;
  onPaperSizeChange: (paperSize: PaperSize) => void;
  onAddLink: (sourceId: string, targetId: string, sourceAnchor?: Coordinates, targetAnchor?: Coordinates) => void;
  onUpdateNode: (id: string, updates: Partial<NodeData>) => void; 
  onUpdateLink: (id: string, updates: Partial<LinkData>) => void;
  onSelectionChange: (nodeIds: string[], linkIds: string[]) => void;
  onNavigate: (viewId: string | null, name?: string) => void;
  onContextMenu: (state: ContextMenuState) => void;
  onBackgroundClick: (e: React.MouseEvent, x: number, y: number) => void;
  onDoubleClickHandler: (type: 'NODE' | 'LINK' | 'MAP' | 'PHASE' | 'ROLE', id?: string) => void;
  
  onDropNode?: (nodeData: NodeData, x: number, y: number) => void;
  showPhaseSeparators?: boolean;
  readOnly?: boolean;
  needsRefresh?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onMapNameStyleChange?: (updates: Partial<MapNameStyle>) => void;
  canDragMapName?: boolean;
}

const CM_PIXELS = 37.8;
const RULER_SIZE = 16;
const DEFAULT_HEADER_W = 100;
const DEFAULT_HEADER_H = 24;
const MIN_ZOOM_PERCENT = 50;
const MAX_ZOOM_PERCENT = 200;
const ZOOM_STEP_PERCENT = 5;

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

interface RichTextLabelProps {
  value: string;
  style: React.CSSProperties;
  testId: string;
}

/** Renders a sanitized object name while preserving rich formatting and user-entered line breaks. */
function RichTextLabel({ value, style, testId }: RichTextLabelProps) {
  return (
    <div
      data-testid={testId}
      className="max-w-full [&_div]:m-0 [&_li]:m-0 [&_ol]:m-0 [&_ol]:list-decimal [&_ol]:pl-4 [&_p]:m-0 [&_ul]:m-0 [&_ul]:list-disc [&_ul]:pl-4"
      style={{ ...style, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(value) }}
    />
  );
}

export const Canvas: React.FC<CanvasProps> = ({
  mapName,
  mapNameStyle,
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
  onCopyNodesForDrag,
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
  showPhaseSeparators,
  readOnly = false,
  needsRefresh = false,
  refreshing = false,
  onRefresh,
  onMapNameStyleChange = () => undefined,
  canDragMapName = false,
}) => {
  const paper = getPaperDimensions(paperSize);
  const effectiveMapNameStyle = getMapNameStyle(mapNameStyle);
  const mapNameContentOffset = getMapNameContentOffset(effectiveMapNameStyle);
  const canvasWidth = paper.width;
  const canvasHeight = paper.height;
  const [zoomPercent, setZoomPercent] = useState(100);
  const zoomScale = zoomPercent / 100;
  const renderedCanvasWidth = canvasWidth * zoomScale;
  const renderedCanvasHeight = canvasHeight * zoomScale;
  const svgRef = useRef<SVGSVGElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const hRulerRef = useRef<HTMLDivElement>(null);
  const vRulerRef = useRef<HTMLDivElement>(null);
  
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredLinkId, setHoveredLinkId] = useState<string | null>(null);
  const [isMapNameSelected, setIsMapNameSelected] = useState(false);
  const [dragState, setDragState] = useState<{
    type: 'NODE' | 'NODE_COPY_PENDING' | 'MAP_NAME' | 'MAP_NAME_RESIZE' | 'ROLE_BORDER' | 'ROLE_HEADER' | 'PHASE_BORDER' | 'PHASE_HEIGHT' | 'SELECTION_BOX' | 'CONNECTING' | 'LINK_ANCHOR' | 'LINK_SEGMENT' | 'RESIZE' | 'DIVISION_HEADER' | 'DIVISION_HEADER_RESIZE' | null;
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

  const visibleLinks = useMemo(() => links.filter(l => l.PARENT_ID === currentViewId), [currentViewId, links]);

  const divisionNodes = visibleNodes.filter(n => n.TYPE === NodeType.GROUP_DIVISION);
  const standardNodes = visibleNodes.filter(n => n.TYPE !== NodeType.GROUP_DIVISION);

  /** Returns the topmost connectable object under a diagram coordinate. */
  const getConnectableNodeAtPoint = (x: number, y: number): NodeData | undefined => {
    const standardNode = [...standardNodes].reverse().find(node =>
      isPointInRect(x, y, { X: node.X, Y: node.Y, WIDTH: node.WIDTH, HEIGHT: node.HEIGHT }),
    );
    if (standardNode) return standardNode;

    return [...divisionNodes].reverse().find(node =>
      isPointOnRectBorder(x, y, { X: node.X, Y: node.Y, WIDTH: node.WIDTH, HEIGHT: node.HEIGHT }, 20),
    );
  };
  const currentPhaseHeight = phases.length > 0 ? (phaseHeight || DEFAULT_PHASE_HEIGHT) : 0;
  const roleOffsetY = mapNameContentOffset + currentPhaseHeight;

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
  }, [visibleLinks, visibleNodes]);

  /** Computes ordered bridge paths once per visible geometry change, not per interaction render. */
  const renderedLinkPaths = React.useMemo(() => {
      const rendered: Record<string, string> = {};
      const earlierBasicPaths: string[] = [];
      visibleLinks.forEach(link => {
          const layout = linkLayouts[link.ID];
          if (!layout) return;
          rendered[link.ID] = generatePathWithJumps(layout.points, earlierBasicPaths) || layout.path;
          earlierBasicPaths.push(layout.path);
      });
      return rendered;
  }, [linkLayouts, visibleLinks]);

  const connectionGuideNodeIds = new Set<string>();
  if (dragState.type === 'CONNECTING' && dragState.targetId) {
    connectionGuideNodeIds.add(dragState.targetId);
    if (hoveredNodeId && hoveredNodeId !== dragState.targetId) connectionGuideNodeIds.add(hoveredNodeId);
  }
  if (dragState.type === 'LINK_ANCHOR' && dragState.targetId) {
    const draggedLink = visibleLinks.find(link => link.ID === dragState.targetId);
    if (draggedLink) {
      connectionGuideNodeIds.add(draggedLink.SOURCE_ID);
      connectionGuideNodeIds.add(draggedLink.TARGET_ID);
    }
  }

  const highlightedEndpointIds = new Set<string>();
  const hoveredLink = visibleLinks.find(link => link.ID === hoveredLinkId);
  if (hoveredLink) {
    highlightedEndpointIds.add(hoveredLink.SOURCE_ID);
    highlightedEndpointIds.add(hoveredLink.TARGET_ID);
  }
  if (hoveredNodeId && visibleLinks.some(link => link.SOURCE_ID === hoveredNodeId || link.TARGET_ID === hoveredNodeId)) {
    highlightedEndpointIds.add(hoveredNodeId);
  }

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsMapNameSelected(false);
    if (readOnly) return;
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
        if (Math.abs(svgP.y - roleOffsetY) < 6 && svgP.x > phaseStartX) {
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
        if (Math.abs(svgP.x - handleX) < 6 && svgP.y >= mapNameContentOffset && svgP.y < roleOffsetY) {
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
        const sourceAnchor = getNearestPerimeterPoint(clickedNode, svgP.x, svgP.y, !hideProcessIds);
        const sourcePosition = getAbsoluteAnchor(clickedNode, sourceAnchor);
        setDragState({
          type: 'CONNECTING',
          targetId: clickedNode.ID,
          startX: sourcePosition.X,
          startY: sourcePosition.Y,
          currentX: svgP.x,
          currentY: svgP.y,
          initialData: { sourceAnchor }
        });
      } else {
        const alreadySelected = selectedNodeIds.has(clickedNode.ID);
        let newSelection = new Set(selectedNodeIds);
        const isCopyGesturePending = alreadySelected && e.ctrlKey;
        if (isCopyGesturePending) {
            newSelection = new Set(selectedNodeIds);
        } else if (e.ctrlKey) {
            if (alreadySelected) newSelection.delete(clickedNode.ID);
            else newSelection.add(clickedNode.ID);
        } else {
            if (!alreadySelected) newSelection = new Set([clickedNode.ID]);
        }
        onSelectionChange(Array.from(newSelection), []);
        if (newSelection.has(clickedNode.ID)) {
            setDragState({
            type: isCopyGesturePending ? 'NODE_COPY_PENDING' : 'NODE',
            targetId: clickedNode.ID, 
            startX: svgP.x,
            startY: svgP.y,
            initialData: { 
                toggleOffOnClick: isCopyGesturePending,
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
    if (readOnly) return;
    if (!dragState.type) return;
    const svgP = getSVGPoint(e);
    const dx = svgP.x - dragState.startX;
    const dy = svgP.y - dragState.startY;

    if (dragState.type === 'MAP_NAME' && dragState.initialData) {
      onMapNameStyleChange({
        X: getSnappedMapNameX(
          dragState.initialData.x + dx,
          effectiveMapNameStyle.WIDTH,
          canvasWidth,
        ),
      });
    } else if (dragState.type === 'MAP_NAME_RESIZE' && dragState.initialData && dragState.handleType) {
      const resized = resizeRectFromHandle(
        dragState.initialData,
        dragState.handleType as ResizeHandle,
        dx,
        dy,
        80,
        20,
        e.ctrlKey,
      );
      onMapNameStyleChange({
        X: resized.x,
        Y: resized.y,
        WIDTH: resized.width,
        HEIGHT: resized.height,
      });
    } else if (dragState.type === 'NODE_COPY_PENDING' && dragState.initialData) {
      if (Math.hypot(dx, dy) < 3) return;
      const copiedNodes = onCopyNodesForDrag?.(
        dragState.initialData.nodes.map((item: { id: string }) => item.id),
        dx,
        dy,
      ) ?? [];
      if (copiedNodes.length > 0) {
        setDragState({
          type: 'NODE',
          targetId: copiedNodes[0].id,
          startX: svgP.x,
          startY: svgP.y,
          initialData: { nodes: copiedNodes },
        });
      } else {
        setDragState(previous => ({ ...previous, type: 'NODE' }));
      }
    } else if (dragState.type === 'NODE' && dragState.initialData) {
      const rawUpdates = dragState.initialData.nodes.map((item: any) => ({
          id: item.id,
          x: item.x + dx,
          y: item.y + dy
      }));
      const updates = snapNodeMoveToStraightLinks(nodes, visibleLinks, rawUpdates);
      onNodesMove(updates);
    } else if (dragState.type === 'DIVISION_HEADER' && dragState.targetId) {
        const { headerX, headerY } = dragState.initialData;
        const newHeaderX = headerX + dx;
        const newHeaderY = headerY + dy;
        onUpdateNode(dragState.targetId, { HEADER_X: newHeaderX, HEADER_Y: newHeaderY });
    } else if (dragState.type === 'DIVISION_HEADER_RESIZE' && dragState.targetId) {
        const { x, y, width, height } = dragState.initialData;
        const resized = resizeRectFromHandle(
          { x, y, width, height },
          dragState.handleType as ResizeHandle,
          dx,
          dy,
          20,
          20,
          e.ctrlKey,
        );
        onUpdateNode(dragState.targetId, {
          HEADER_X: resized.x,
          HEADER_Y: resized.y,
          HEADER_WIDTH: resized.width,
          HEADER_HEIGHT: resized.height,
        });
    } else if (dragState.type === 'RESIZE' && dragState.targetId) {
        const { x, y, width, height } = dragState.initialData;

        // Determine min width and height based on node type
        const resizingNode = visibleNodes.find(n => n.ID === dragState.targetId);
        const isUnitProcessWithId = resizingNode?.TYPE === NodeType.UNIT_PROCESS && resizingNode?.PROCESS_ID;
        
        const minWidth = resizingNode?.TYPE === NodeType.UNIT_PROCESS ? 40 : 20;
        const minHeight = isUnitProcessWithId ? 40 : 20;
        const resized = resizeRectFromHandle(
          { x, y, width, height },
          dragState.handleType as ResizeHandle,
          dx,
          dy,
          minWidth,
          minHeight,
          e.ctrlKey,
        );
        onNodeResize(dragState.targetId, resized.x, resized.y, resized.width, resized.height);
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
               const relativePos = getNearestPerimeterPoint(node, svgP.x, svgP.y, !hideProcessIds);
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
    if (readOnly) return;
    const svgP = getSVGPoint(e);

    if (dragState.type === 'CONNECTING') {
        const targetNode = getConnectableNodeAtPoint(svgP.x, svgP.y);

        if (targetNode && targetNode.ID !== dragState.targetId) {
          const targetAnchor = getNearestPerimeterPoint(targetNode, svgP.x, svgP.y, !hideProcessIds);
          onAddLink(dragState.targetId!, targetNode.ID, dragState.initialData?.sourceAnchor, targetAnchor);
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
    } else if (dragState.type === 'NODE_COPY_PENDING' && dragState.targetId && dragState.initialData?.toggleOffOnClick) {
        const newSelection = new Set(selectedNodeIds);
        newSelection.delete(dragState.targetId);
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
      if (readOnly) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
      if (readOnly) return;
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
    if (readOnly) return;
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
        const x = i * zoomScale;
        elements.push(<line key={`maj-${i}`} x1={x} y1={10} x2={x} y2={RULER_SIZE} stroke="#9ca3af" strokeWidth={1} />);
        elements.push(<text key={`txt-${i}`} x={x + 2} y={8} fontSize={9} fill="#6b7280" className="select-none">{Math.round(i/CM_PIXELS)}</text>);
        
        for (let j = 1; j < 10; j++) {
            const mx = x + (j * CM_PIXELS * zoomScale / 10);
            if (mx > renderedCanvasWidth) break;
            const h = j === 5 ? 8 : 4;
            const yStart = RULER_SIZE - h;
            elements.push(<line key={`min-${i}-${j}`} x1={mx} y1={yStart} x2={mx} y2={RULER_SIZE} stroke="#d1d5db" strokeWidth={1} />);
        }
    }
    return (
        <svg width={renderedCanvasWidth} height={RULER_SIZE} className="bg-gray-50 border-b border-gray-300 display-block">
             {elements}
        </svg>
    );
  };

  const renderVerticalRuler = () => {
    const elements = [];
    for (let i = 0; i <= canvasHeight; i += CM_PIXELS) {
        const y = i * zoomScale;
        elements.push(<line key={`maj-${i}`} x1={10} y1={y} x2={RULER_SIZE} y2={y} stroke="#9ca3af" strokeWidth={1} />);
        elements.push(
            <text key={`txt-${i}`} x={2} y={y - 2} fontSize={9} fill="#6b7280" className="select-none" transform={`rotate(-90, 8, ${y})`}>
                {Math.round(i/CM_PIXELS)}
            </text>
        );

        for (let j = 1; j < 10; j++) {
            const my = y + (j * CM_PIXELS * zoomScale / 10);
            if (my > renderedCanvasHeight) break;
            const w = j === 5 ? 8 : 4;
            const xStart = RULER_SIZE - w;
            elements.push(<line key={`min-${i}-${j}`} x1={xStart} y1={my} x2={RULER_SIZE} y2={my} stroke="#d1d5db" strokeWidth={1} />);
        }
    }
    return (
        <svg width={RULER_SIZE} height={renderedCanvasHeight} className="bg-gray-50 border-r border-gray-300 display-block">
            {elements}
        </svg>
    );
  };

  const horizontalRuler = renderHorizontalRuler();
  const verticalRuler = renderVerticalRuler();

  /** Renders the page-specific Map name with the project-wide shared presentation style. */
  const renderMapNameHeader = () => {
    const style = effectiveMapNameStyle;
    return (
      <g
        className={`map-name-layer ${canDragMapName ? 'cursor-ew-resize' : ''}`}
        data-testid="map-name-layer"
        aria-label="Process Map Name"
        onMouseDown={(event) => {
          if (event.button !== 0) return;
          setIsMapNameSelected(true);
          onSelectionChange([], []);
          if (!canDragMapName) {
            event.stopPropagation();
            return;
          }
          const svgPoint = getSVGPoint(event);
          setDragState({
            type: 'MAP_NAME',
            startX: svgPoint.x,
            startY: svgPoint.y,
            initialData: { x: style.X },
          });
          event.stopPropagation();
        }}
      >
        <rect
          data-testid="map-name-background"
          x={style.X}
          y={style.Y}
          width={style.WIDTH}
          height={style.HEIGHT}
          rx={style.BORDER_RADIUS}
          ry={style.BORDER_RADIUS}
          fill={style.BACKGROUND_COLOR}
          stroke={style.BORDER_COLOR}
          strokeWidth={style.BORDER_WIDTH}
          strokeDasharray={getStrokeDashArray(style.BORDER_STYLE)}
        />
        <foreignObject x={style.X} y={style.Y} width={style.WIDTH} height={style.HEIGHT} pointerEvents="none">
          <div
            data-testid="map-name-text"
            style={{
              alignItems: 'center',
              boxSizing: 'border-box',
              color: style.TEXT_COLOR,
              display: 'flex',
              fontFamily: style.FONT_FAMILY,
              fontSize: `${style.FONT_SIZE}px`,
              fontStyle: style.FONT_STYLE,
              fontWeight: style.FONT_WEIGHT,
              height: '100%',
              justifyContent: 'center',
              overflow: 'hidden',
              padding: '2px 8px',
              textAlign: 'center',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              width: '100%',
            }}
          >
            {mapName}
          </div>
        </foreignObject>
        {isMapNameSelected && (
          <g data-testid="map-name-selection" data-export-exclude="true">
            <rect
              x={style.X}
              y={style.Y}
              width={style.WIDTH}
              height={style.HEIGHT}
              rx={style.BORDER_RADIUS}
              ry={style.BORDER_RADIUS}
              fill="none"
              stroke="#2563eb"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
            {([
              ['nw', style.X, style.Y],
              ['n', style.X + style.WIDTH / 2, style.Y],
              ['ne', style.X + style.WIDTH, style.Y],
              ['e', style.X + style.WIDTH, style.Y + style.HEIGHT / 2],
              ['se', style.X + style.WIDTH, style.Y + style.HEIGHT],
              ['s', style.X + style.WIDTH / 2, style.Y + style.HEIGHT],
              ['sw', style.X, style.Y + style.HEIGHT],
              ['w', style.X, style.Y + style.HEIGHT / 2],
            ] as Array<[ResizeHandle, number, number]>).map(([handle, x, y]) => (
              <rect
                key={`map-name-selection-handle-${handle}`}
                data-testid={`map-name-resize-${handle}`}
                x={x - 3}
                y={y - 3}
                width={6}
                height={6}
                fill="white"
                stroke="#2563eb"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                className={
                  handle === 'n' || handle === 's' ? 'cursor-ns-resize'
                    : handle === 'e' || handle === 'w' ? 'cursor-ew-resize'
                      : handle === 'nw' || handle === 'se' ? 'cursor-nwse-resize'
                        : 'cursor-nesw-resize'
                }
                pointerEvents={canDragMapName ? 'all' : 'none'}
                onMouseDown={(event) => {
                  if (!canDragMapName || event.button !== 0) return;
                  const svgPoint = getSVGPoint(event);
                  setDragState({
                    type: 'MAP_NAME_RESIZE',
                    handleType: handle,
                    startX: svgPoint.x,
                    startY: svgPoint.y,
                    initialData: {
                      x: style.X,
                      y: style.Y,
                      width: style.WIDTH,
                      height: style.HEIGHT,
                    },
                  });
                  event.stopPropagation();
                }}
              />
            ))}
          </g>
        )}
      </g>
    );
  };

  /** Shows the exact paper center while movable objects or the Map Name are being dragged. */
  const renderDragCenterGuides = () => {
    if (dragState.type !== 'NODE' && dragState.type !== 'NODE_COPY_PENDING' && dragState.type !== 'MAP_NAME') return null;
    return (
      <g data-testid="drag-center-guides" data-export-exclude="true" pointerEvents="none">
        <line
          data-testid="drag-center-guide-vertical"
          x1={canvasWidth / 2}
          y1={0}
          x2={canvasWidth / 2}
          y2={canvasHeight}
          stroke="#2563eb"
          strokeWidth={1}
          strokeDasharray="5 5"
          vectorEffect="non-scaling-stroke"
        />
        <line
          data-testid="drag-center-guide-horizontal"
          x1={0}
          y1={canvasHeight / 2}
          x2={canvasWidth}
          y2={canvasHeight / 2}
          stroke="#2563eb"
          strokeWidth={1}
          strokeDasharray="5 5"
          vectorEffect="non-scaling-stroke"
        />
      </g>
    );
  };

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
    const phaseLayouts = phases.map(phase => {
        const x = cumulativeX;
        cumulativeX += phase.WIDTH;
        return { phase, x, width: phase.WIDTH };
    });

    return (
        <g className="phases-layer">
            {phaseLayouts.map(({ phase, x, width }) => {
                const yTop = mapNameContentOffset + 2;
                const yBottom = mapNameContentOffset + headerHeight - 2;
                const yMid = mapNameContentOffset + (headerHeight / 2);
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
                             y={mapNameContentOffset + (headerHeight / 2)}
                             dy={4}
                             fill="#374151"
                             textAnchor="middle"
                             style={{ ...BASE_TEXT_STYLE, fontSize: '14px', fontWeight: 'bold' }}
                             className="select-none"
                         >
                            {phase.NAME}
                         </text>
                    </g>
                );
            })}
            <g className="phase-width-resizers-layer" data-testid="phase-width-resizers-layer">
                {phaseLayouts.map(({ phase, x, width }) => {
                    const isPhaseResizing = dragState.type === 'PHASE_BORDER' && dragState.targetId === phase.ID;
                    return (
                        <g
                            key={`phase-resizer-${phase.ID}`}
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
                            <rect x={x + width - 5} y={mapNameContentOffset} width={10} height={headerHeight} fill="transparent" />
                            <g
                                transform={`translate(${x + width}, ${mapNameContentOffset + (headerHeight / 2)})`}
                                className={`transition-opacity ${isPhaseResizing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                                data-testid={`phase-width-resizer-${phase.ID}`}
                                data-export-exclude="true"
                            >
                                <rect x={-5} y={-14} width={10} height={28} rx={5} fill="white" stroke="#94a3b8" strokeWidth={1} className="group-hover:stroke-blue-500 shadow-sm" />
                                <line x1={-2} y1={-6} x2={-2} y2={6} stroke="#cbd5e1" strokeWidth={1} className="group-hover:stroke-blue-400" />
                                <line x1={2} y1={-6} x2={2} y2={6} stroke="#cbd5e1" strokeWidth={1} className="group-hover:stroke-blue-400" />
                            </g>
                        </g>
                    );
                })}
            </g>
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
                        y1={mapNameContentOffset}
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
    const isSelected = selectedNodeIds.has(node.ID) || connectionGuideNodeIds.has(node.ID) || highlightedEndpointIds.has(node.ID);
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
        const nameFillColor = node.NAME_FILL_COLOR || node.BACKGROUND_COLOR || 'white';
        const nameTextColor = node.NAME_TEXT_COLOR || node.TEXT_COLOR || '#1f2937';
        const nameTextStyle = { ...textStyle, color: nameTextColor };
        if (node.PROCESS_ID) {
            if (hideProcessIds) {
                 shape = (
                    <g>
                        <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} fill={nameFillColor} />
                    </g>
                );
                textContent = (
                    <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
                        <div style={{ ...FLEX_CENTER_STYLE, padding: '4px' }}>
                            <RichTextLabel value={node.LABEL} style={nameTextStyle} testId={`unit-process-name-${node.ID}`} />
                        </div>
                    </foreignObject>
                );
            } else {
                const headerHeight = UNIT_PROCESS_HEADER_HEIGHT;
                const bodyHeight = node.HEIGHT - headerHeight;
                const processIdFillColor = node.PROCESS_ID_FILL_COLOR || node.BACKGROUND_COLOR || '#f9fafb';
                const processIdTextColor = node.PROCESS_ID_TEXT_COLOR || node.TEXT_COLOR || '#4b5563';
                
                shape = (
                    <g>
                        <rect data-testid={`unit-process-name-fill-${node.ID}`} width={node.WIDTH} height={node.HEIGHT} rx={4} fill={nameFillColor} fillOpacity={node.FILL_OPACITY ?? 1} />
                        <path
                          data-testid={`unit-process-id-fill-${node.ID}`}
                          d={`M 4 0 H ${node.WIDTH - 4} Q ${node.WIDTH} 0 ${node.WIDTH} 4 V ${headerHeight} H 0 V 4 Q 0 0 4 0 Z`}
                          fill={processIdFillColor}
                          fillOpacity={node.FILL_OPACITY ?? 1}
                        />
                        <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} fill="none" />
                        <line x1={0} y1={headerHeight} x2={node.WIDTH} y2={headerHeight} stroke={commonProps.stroke} strokeWidth={1} />
                    </g>
                );
                textContent = (
                    <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
                        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
                            <div data-testid={`unit-process-id-text-${node.ID}`} style={{ height: `${headerHeight}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 'bold', color: processIdTextColor, fontFamily: FONT_FAMILY }}>
                                {node.PROCESS_ID}
                            </div>
                            <div style={{ height: `${bodyHeight}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px', textAlign: 'center', overflow: 'hidden' }}>
                                <RichTextLabel value={node.LABEL} style={nameTextStyle} testId={`unit-process-name-${node.ID}`} />
                            </div>
                        </div>
                    </foreignObject>
                );
            }
        } else {
            shape = (
                <g>
                    <rect width={node.WIDTH} height={node.HEIGHT} rx={4} {...commonProps} fill={nameFillColor} />
                </g>
            );
            textContent = (
                 <foreignObject width={node.WIDTH} height={node.HEIGHT} className="pointer-events-none">
                    <div style={{ ...FLEX_CENTER_STYLE, padding: '4px' }}>
                        <RichTextLabel value={node.LABEL} style={nameTextStyle} testId={`unit-process-name-${node.ID}`} />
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
            const helpIconRadius = Math.min(13, Math.max(10, Math.min(node.WIDTH, node.HEIGHT) * 0.12));
            shape = (
             <g>
                 <rect
                     data-testid={`help-expanded-rect-${node.ID}`}
                     width={node.WIDTH}
                     height={node.HEIGHT}
                     rx={4}
                     {...commonProps}
                     fill={node.BACKGROUND_COLOR || "#eff6ff"}
                     stroke={isSelected ? '#2563eb' : (node.BORDER_COLOR || "#60a5fa")}
                 />
                 <foreignObject width={node.WIDTH} height={node.HEIGHT}>
                     <div style={{ padding: '8px', fontSize: '12px', overflow: 'auto', height: '100%', color: textColor || '#1e40af', fontFamily: FONT_FAMILY }}>
                         <span style={{ fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>{node.LABEL || 'Help'}</span>
                        {isRichTextEmpty(node.DESCRIPTION || '') ? (
                            <span>No description</span>
                        ) : (
                            <div
                                className="help-rich-text [&_ol]:list-decimal [&_ol]:pl-4 [&_ul]:list-disc [&_ul]:pl-4"
                                style={{ whiteSpace: 'pre-wrap' }}
                                dangerouslySetInnerHTML={{ __html: sanitizeRichText(node.DESCRIPTION || '') }}
                            />
                         )}
                     </div>
                 </foreignObject>
                 <g
                     data-testid={`help-expanded-icon-${node.ID}`}
                     className="pointer-events-none"
                     aria-hidden="true"
                 >
                     <circle
                         cx={0}
                         cy={0}
                         r={helpIconRadius}
                         fill={node.BORDER_COLOR || '#60a5fa'}
                         stroke="#2563eb"
                         strokeWidth={1}
                     />
                     <text
                         x={0}
                         y={0}
                         dy="0.35em"
                         textAnchor="middle"
                         fill="#ffffff"
                         style={{ fontSize: `${helpIconRadius * 1.15}px`, fontWeight: 'bold', fontFamily: FONT_FAMILY }}
                     >
                         ?
                     </text>
                 </g>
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
    const safeNodeUrl = getSafeNodeUrl(node.URL);
    const isClickable = Boolean(hideProcessIds && safeNodeUrl && node.TYPE === NodeType.UNIT_PROCESS);
    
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
        onMouseEnter={() => setHoveredNodeId(node.ID)}
        onMouseLeave={() => setHoveredNodeId(current => current === node.ID ? null : current)}
        onDoubleClick={(e) => { e.stopPropagation(); onDoubleClickHandler('NODE', node.ID); }}
        onContextMenu={(e) => handleContextMenu(e, 'NODE', node.ID)}
        onClick={(e) => {
            // For the editor experience, allow normal selection.
            // Click propagation for link is handled by the <a> tag itself.
        }}
        className={isClickable ? "cursor-pointer" : ""}
      >
        {isClickable ? (
            <a href={safeNodeUrl!} target="_blank" rel="noopener noreferrer">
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

    const { path: basicPath } = layout;
    const isSelected = selectedLinkIds.has(link.ID);
    const d = renderedLinkPaths[link.ID] || basicPath;

    return (
      <g 
        key={link.ID} 
        onClick={(e) => { e.stopPropagation(); onSelectionChange([], [link.ID]); }}
        onDoubleClick={(e) => { e.stopPropagation(); onDoubleClickHandler('LINK', link.ID); }}
        onContextMenu={(e) => handleContextMenu(e, 'LINK', link.ID)}
        className="group cursor-pointer"
        onMouseEnter={() => setHoveredLinkId(link.ID)}
        onMouseLeave={() => setHoveredLinkId(current => current === link.ID ? null : current)}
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
            {(dragState.type === 'CONNECTING' || dragState.type === 'LINK_ANCHOR') && Array.from(connectionGuideNodeIds).flatMap(nodeId => {
                const node = visibleNodes.find(item => item.ID === nodeId);
                if (!node) return [];
                return getConnectionAnchorCandidates(node, !hideProcessIds).map((relative, index) => {
                    const position = getAbsoluteAnchor(node, relative);
                    return (
                        <g key={`connection-anchor-${node.ID}-${index}`} data-testid={`connection-anchor-${node.ID}-${index}`} data-export-exclude="true" pointerEvents="none" aria-hidden="true">
                            <circle cx={position.X} cy={position.Y} r={5} fill="white" stroke="#2563eb" strokeWidth={2} />
                            <circle cx={position.X} cy={position.Y} r={1.5} fill="#2563eb" />
                        </g>
                    );
                });
            })}

            {phases.length > 0 && (() => {
                 const totalPhaseWidth = phases.reduce((acc, p) => acc + p.WIDTH, 0);
                 const resizeHandleCenterX = roleHeaderWidth + 24;
                 const headerHeight = currentPhaseHeight;
                 const headerBottom = mapNameContentOffset + headerHeight;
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
                            y={headerBottom - 4}
                            width={Math.max(3000, totalPhaseWidth)} 
                            height={8} 
                            fill="transparent"
                         />
                         <line 
                            x1={roleHeaderWidth} 
                            y1={headerBottom}
                            x2={Math.max(3000, roleHeaderWidth + totalPhaseWidth)} 
                            y2={headerBottom}
                            stroke={isPhaseHeightResizing ? '#93c5fd' : 'transparent'}
                            strokeWidth={2}
                            strokeDasharray="4 2"
                            className="group-hover:stroke-blue-200 transition-colors pointer-events-none"
                         />
                          
                         <g
                            transform={`translate(${resizeHandleCenterX}, ${headerBottom})`}
                            className={`transition-opacity ${isPhaseHeightResizing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                            data-testid="phase-height-resizer"
                            data-export-exclude="true"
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
                    <g key={`resize-${nodeId}`} data-export-exclude="true">
                        {handles.map(h => {
                            const pos = getGlobalHandlePos(node, h);
                            return (
                                <rect 
                                    key={h}
                                    data-testid={`node-resize-${nodeId}-${h}`}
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
                    <g key={`anchor-${linkId}`} data-export-exclude="true">
                        {startPos && (
                            <circle data-testid={`link-source-anchor-${linkId}`} cx={startPos.X} cy={startPos.Y} r={5} fill="#2563eb" stroke="white" strokeWidth={2} className="cursor-crosshair" onMouseDown={(event) => {
                                setDragState({ type: 'LINK_ANCHOR', targetId: link.ID, handleType: 'source', startX: startPos.X, startY: startPos.Y });
                                event.stopPropagation();
                            }} />
                        )}
                        {endPos && (
                            <circle data-testid={`link-target-anchor-${linkId}`} cx={endPos.X} cy={endPos.Y} r={5} fill="#2563eb" stroke="white" strokeWidth={2} className="cursor-crosshair" onMouseDown={(event) => {
                                setDragState({ type: 'LINK_ANCHOR', targetId: link.ID, handleType: 'target', startX: endPos.X, startY: endPos.Y });
                                event.stopPropagation();
                            }} />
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
                        data-export-exclude="true"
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
          {needsRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="mr-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-wait"
              aria-label={`${mapName} 변경사항 다시 불러오기`}
              title="변경사항 다시 불러오기"
            >
              <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''}/>
            </button>
          )}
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
        <div className="ml-3 flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded border border-gray-300 bg-white" aria-label="Process Map 확대 축소">
            <button type="button" onClick={() => setZoomPercent(value => Math.max(MIN_ZOOM_PERCENT, value - ZOOM_STEP_PERCENT))} disabled={zoomPercent <= MIN_ZOOM_PERCENT} aria-label="Zoom out" title="축소 (-5%)" className="flex h-6 w-6 items-center justify-center text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300">
              <Minus size={13} />
            </button>
            <span className="w-10 border-x border-gray-200 text-center text-[10px] font-bold text-gray-600" aria-live="polite">{zoomPercent}%</span>
            <button type="button" onClick={() => setZoomPercent(value => Math.min(MAX_ZOOM_PERCENT, value + ZOOM_STEP_PERCENT))} disabled={zoomPercent >= MAX_ZOOM_PERCENT} aria-label="Zoom in" title="확대 (+5%)" className="flex h-6 w-6 items-center justify-center text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300">
              <Plus size={13} />
            </button>
          </div>
          <label className="flex items-center gap-1.5" title="현재 Process Map의 용지 크기">
            <span className="font-semibold text-gray-500">용지</span>
            <select
              value={paperSize}
              disabled={readOnly}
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
                   width={renderedCanvasWidth}
                   height={renderedCanvasHeight}
                   viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
                   data-zoom-percent={zoomPercent}
                   aria-readonly={readOnly}
                   className="block overflow-visible bg-white shadow-sm"
                  onMouseDown={handleMouseDown}
                  onContextMenu={(e) => handleContextMenu(e, 'CANVAS')}
                  onDoubleClick={() => onDoubleClickHandler('MAP')}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                   style={{ fontFamily: FONT_FAMILY, width: renderedCanvasWidth, height: renderedCanvasHeight }}
                >
                  <Defs />
                  {renderMapNameHeader()}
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
                  {renderDragCenterGuides()}
                  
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
