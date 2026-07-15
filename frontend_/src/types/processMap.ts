export type NodeType = 'UNIT_PROCESS' | 'UNIT_PROCESS_NO_ID' | 'GROUP_PROCESS' | 'BUSINESS_AREA' | 'DECISION' | 'TEXT' | 'OUTPUT' | 'START' | 'END' | 'HELP';
export type ToolMode = 'SELECT' | 'CONNECT_STRAIGHT' | 'CONNECT_ELBOW' | `CREATE_${NodeType}`;
export type LineStyle = 'SOLID' | 'DOTTED' | 'DASHED';
export type LinkType = 'STRAIGHT' | 'ELBOW';
export type ArrowShape = 'NONE' | 'ARROW' | 'TRIANGLE_FILLED' | 'TRIANGLE_EMPTY' | 'CIRCLE';
export type PaperSize = 'A4' | 'A3' | 'A2';
export type PaperOrientation = 'LANDSCAPE' | 'PORTRAIT';

export interface Point { x: number; y: number; }
export interface Size { width: number; height: number; }

export interface ProcessNode extends Point, Size {
  id: string;
  type: NodeType;
  label: string;
  description: string;
  url?: string;
  processId?: string;
  fill: string;
  stroke: string;
  textColor: string;
}

export interface ProcessEdge {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
  linkType: LinkType;
  lineStyle: LineStyle;
  startMarker: ArrowShape;
  endMarker: ArrowShape;
  color: string;
  sourceAnchor?: Point;
  targetAnchor?: Point;
  controlPoints?: Point[];
}

export interface ProcessRole { id: string; parentId?: string; name: string; height: number; color: string; }
export interface ProcessPhase { id: string; name: string; width: number; color: string; }

export interface ProcessMap {
  id: string;
  name: string;
  description: string;
  version: number;
  paperSize?: PaperSize;
  paperOrientation?: PaperOrientation;
  roleHeaderWidth?: number;
  phaseHeaderHeight?: number;
  showRulers?: boolean;
  hideProcessId?: boolean;
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  roles: ProcessRole[];
  phases: ProcessPhase[];
}

export interface ProjectInfo {
  id: string;
  name: string;
  description: string;
  customer: string;
  startDate: string;
  endDate: string;
}
export type InspectorTarget = { kind: 'NODE' | 'EDGE' | 'ROLE' | 'PHASE'; id: string } | null;
export interface EditorSelection { nodeIds: string[]; edgeId: string | null; }

export interface EditorState {
  map: ProcessMap;
  tool: ToolMode;
  selection: EditorSelection;
  connectionSourceId: string | null;
  zoom: number;
  statusMessage: string;
  saveState: 'IDLE' | 'SAVING' | 'SAVED' | 'ERROR';
}

export type EditorAction =
  | { type: 'SET_TOOL'; tool: ToolMode }
  | { type: 'SELECT_NODE'; nodeId: string | null; additive?: boolean }
  | { type: 'SELECT_EDGE'; edgeId: string | null }
  | { type: 'ADD_NODE'; node: ProcessNode }
  | { type: 'MOVE_NODE'; nodeId: string; point: Point }
  | { type: 'UPDATE_NODE'; nodeId: string; changes: Partial<ProcessNode> }
  | { type: 'ADD_EDGE'; edge: ProcessEdge }
  | { type: 'UPDATE_EDGE'; edgeId: string; changes: Partial<ProcessEdge> }
  | { type: 'START_CONNECTION'; nodeId: string }
  | { type: 'ALIGN_NODES'; axis: 'LEFT' | 'CENTER' | 'RIGHT' | 'TOP' | 'MIDDLE' | 'BOTTOM' }
  | { type: 'DELETE_SELECTION' }
  | { type: 'SET_ZOOM'; zoom: number }
  | { type: 'REPLACE_MAP'; map: ProcessMap }
  | { type: 'SET_SAVE_STATE'; saveState: EditorState['saveState']; message: string };
