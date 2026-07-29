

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
  id?: string;
  email: string;
  name: string;
  token?: string;
  password?: string;
}

export type ProjectRole = 'OWNER' | 'ADMIN' | 'VIEWER';

export interface ProjectMember {
  projectId: string;
  user: User;
  role: ProjectRole;
  joinedAt: string;
}

export type MembershipApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ProjectMembershipApplication {
  id: string;
  projectId: string;
  applicant: User;
  requestedRole: Exclude<ProjectRole, 'OWNER'>;
  status: MembershipApplicationStatus;
  requestedAt: string;
}

export interface ProjectShareCode {
  id: string;
  code: string;
  joinUrl?: string;
  role: Exclude<ProjectRole, 'OWNER'>;
  expiresAt?: string;
  maxUseCount?: number;
  useCount?: number;
  revoked?: boolean;
}

export interface ProcessMapLock {
  projectId: string;
  mapId: string;
  lockToken: string;
  clientInstanceId: string;
  holder: User;
  acquiredAt: string;
  expiresAt: string;
  version?: number;
  renewAfterSeconds?: number;
}

export interface ProjectInfo {
  id?: string;
  name: string;
  startDate: string;
  endDate: string;
  customer: string;
  shareCode?: string;
  myRole?: ProjectRole;
  version?: number;
  participantCount?: number;
  ownerName?: string;
  ownerEmail?: string;
}

export interface Role {
  ID: string;
  NAME: string;
  HEIGHT: number;
  /** Distinguishes explicit user sizing from automatic paper distribution. */
  SIZE_ADJUSTED?: boolean;
  ORDER: number;
  COLOR?: string;
  TEXT_COLOR?: string;
  PARENT_ID?: string | null;
}

export interface Phase {
  ID: string;
  NAME: string;
  WIDTH: number;
  /** Distinguishes explicit user sizing from automatic paper distribution. */
  SIZE_ADJUSTED?: boolean;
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
  PROCESS_ID_FILL_COLOR?: string;
  PROCESS_ID_TEXT_COLOR?: string;
  NAME_FILL_COLOR?: string;
  NAME_TEXT_COLOR?: string;
  BORDER_STYLE?: LineStyle;
  BORDER_WIDTH?: number;
  HELP_VISIBLE?: boolean;
  HELP_EXPANDED_WIDTH?: number;
  HELP_EXPANDED_HEIGHT?: number;
  
  NODE_SHAPE?: 'RECT' | 'ROUNDED' | 'NONE';

  HEADER_SHAPE?: 'RECT' | 'ROUNDED';
  HEADER_X?: number;
  HEADER_Y?: number;
  HEADER_WIDTH?: number;
  HEADER_HEIGHT?: number;
  HEADER_COLOR?: string;
  HEADER_BORDER_COLOR?: string;
  HEADER_TEXT_COLOR?: string;
  CREATED_AT?: string;
  UPDATED_AT?: string;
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

export interface MapNameStyle {
  X: number;
  Y: number;
  WIDTH: number;
  HEIGHT: number;
  FONT_FAMILY: string;
  FONT_SIZE: number;
  FONT_WEIGHT: 'normal' | 'bold';
  FONT_STYLE: 'normal' | 'italic';
  TEXT_COLOR: string;
  BACKGROUND_COLOR: string;
  BORDER_COLOR: string;
  BORDER_WIDTH: number;
  BORDER_STYLE: LineStyle;
  BORDER_RADIUS: number;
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
  MAP_NAME_STYLE?: MapNameStyle;
  CREATED_AT?: string;
  UPDATED_AT?: string;
}

export interface ObjectLibraryUsage {
  diagramId: string;
  diagramName: string;
}

export interface ObjectLibraryItem {
  key: string;
  node: NodeData;
  usages: ObjectLibraryUsage[];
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
