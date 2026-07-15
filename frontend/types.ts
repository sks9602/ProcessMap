

export enum NodeType {
  UNIT_PROCESS = 'UNIT_PROCESS',
  GROUP_PROCESS = 'GROUP_PROCESS',
  GROUP_DIVISION = 'GROUP_DIVISION',
  DECISION = 'DECISION',
  HELP = 'HELP',
  START = 'START',
  END = 'END',
  TEXT_INPUT = 'TEXT_INPUT',
  TEXT_OUTPUT = 'TEXT_OUTPUT',
}

export enum LinkType {
  STRAIGHT = 'STRAIGHT',
  ELBOW = 'ELBOW',
}

export type PaperSize = 'A4' | 'A3' | 'B4' | 'B3';

export enum LineStyle {
  SOLID = 'SOLID',
  DASHED = 'DASHED',
  DOTTED = 'DOTTED',
}

export enum ArrowShape {
  NONE = 'NONE',
  ARROW = 'ARROW',
  TRIANGLE_EMPTY = 'TRIANGLE_EMPTY',
  TRIANGLE_FILLED = 'TRIANGLE_FILLED',
  CIRCLE = 'CIRCLE',
}

export interface Coordinates {
  X: number;
  Y: number;
}

export interface Size {
  WIDTH: number;
  HEIGHT: number;
}

export interface User {
  email: string;
  name: string;
  token?: string;
  password?: string;
}

export type OAuthProvider = 'google' | 'naver' | 'kakao';

export interface ProjectInfo {
  id?: string;
  name: string;
  startDate: string;
  endDate: string;
  customer: string;
}

export interface Role {
  ID: string;
  NAME: string;
  HEIGHT: number;
  ORDER: number;
  COLOR?: string;
  TEXT_COLOR?: string;
  PARENT_ID?: string | null;
}

export interface Phase {
  ID: string;
  NAME: string;
  WIDTH: number;
  HEIGHT?: number;
  ORDER: number;
  DESCRIPTION?: string;
  COLOR?: string;
  PARENT_ID?: string | null;
}

export interface NodeData {
  ID: string;
  TYPE: NodeType;
  PARENT_ID: string | null;
  X: number;
  Y: number;
  WIDTH: number;
  HEIGHT: number;
  LABEL: string;
  PROCESS_ID?: string;
  DESCRIPTION?: string;
  URL?: string;
  BORDER_COLOR?: string;
  BACKGROUND_COLOR?: string;
  FILL_OPACITY?: number;
  TEXT_COLOR?: string;
  BORDER_STYLE?: LineStyle;
  BORDER_WIDTH?: number;
  HELP_VISIBLE?: boolean;
  
  NODE_SHAPE?: 'RECT' | 'ROUNDED' | 'NONE';

  HEADER_SHAPE?: 'RECT' | 'ROUNDED';
  HEADER_X?: number;
  HEADER_Y?: number;
  HEADER_WIDTH?: number;
  HEADER_HEIGHT?: number;
  HEADER_COLOR?: string;
  HEADER_BORDER_COLOR?: string;
  HEADER_TEXT_COLOR?: string;
}

export interface LinkData {
  ID: string;
  SOURCE_ID: string;
  TARGET_ID: string;
  PARENT_ID: string | null;
  TYPE: LinkType;
  STYLE: LineStyle;
  LINE_WIDTH?: number;
  COLOR: string;
  START_MARKER: ArrowShape;
  END_MARKER: ArrowShape;
  LABEL?: string;
  DESCRIPTION?: string;
  SOURCE_ANCHOR?: Coordinates;
  TARGET_ANCHOR?: Coordinates;
  CONTROL_POINTS?: number[]; 
  PATH?: string;
}

export interface DiagramData {
  ID: string;
  NAME: string;
  DESCRIPTION: string;
  NODES: NodeData[];
  LINKS: LinkData[];
  ROLES: Role[];
  PHASES: Phase[];
  PHASE_HEIGHT?: number;
  HIDE_PROCESS_IDS?: boolean;
  SHOW_PHASE_SEPARATORS?: boolean;
  PAPER_SIZE?: PaperSize;
}

export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  svgX?: number;
  svgY?: number;
  targetId?: string;
  targetType?: 'CANVAS' | 'NODE' | 'LINK' | 'ROLE' | 'MINIMAP';
  diagramId?: string;
}

export type ToolMode = 
  | 'SELECT' 
  | 'CONNECT_STRAIGHT' 
  | 'CONNECT_ELBOW'
  | 'CREATE_UNIT_PROCESS'
  | 'CREATE_UNIT_PROCESS_NO_ID'
  | 'CREATE_GROUP_PROCESS'
  | 'CREATE_GROUP_DIVISION'
  | 'CREATE_DECISION'
  | 'CREATE_HELP'
  | 'CREATE_START'
  | 'CREATE_END'
  | 'CREATE_TEXT_INPUT'
  | 'CREATE_TEXT_OUTPUT';

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
