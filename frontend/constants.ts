
import { LinkType, LineStyle, ArrowShape, NodeType } from './types';
import { DEFAULT_PAPER_SIZE } from './paperSizes';
import { DEFAULT_MAP_NAME_STYLE } from './utils/mapNameStyle';

export const DEFAULT_PROJECT_INFO = {
  id: 'process-map-studio-default',
  name: 'Process Map Studio',
  customer: 'ProcessMap',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
};

export const DEFAULT_NODE_SIZE = {
  [NodeType.UNIT_PROCESS]: { WIDTH: 140, HEIGHT: 50 },
  [NodeType.GROUP_PROCESS]: { WIDTH: 160, HEIGHT: 50 },
  [NodeType.GROUP_DIVISION]: { WIDTH: 300, HEIGHT: 200 },
  [NodeType.DECISION]: { WIDTH: 100, HEIGHT: 80 },
  [NodeType.HELP]: { WIDTH: 30, HEIGHT: 30 },
  [NodeType.START]: { WIDTH: 30, HEIGHT: 30 },
  [NodeType.END]: { WIDTH: 30, HEIGHT: 30 },
  [NodeType.TEXT_INPUT]: { WIDTH: 120, HEIGHT: 20 },
  [NodeType.TEXT_OUTPUT]: { WIDTH: 120, HEIGHT: 50 },
};

export const COLORS = {
  selection: '#3b82f6',
  grid: '#e5e7eb',
  nodeBorder: '#374151',
  linkDefault: '#6b7280',
};

export const DEFAULT_PHASE_HEIGHT = 40;
export const PHASE_HEADER_HEIGHT = 40; 

export const DEFAULT_NEW_LINK = {
  TYPE: LinkType.ELBOW,
  STYLE: LineStyle.SOLID,
  LINE_WIDTH: 1,
  COLOR: COLORS.linkDefault,
  START_MARKER: ArrowShape.NONE,
  END_MARKER: ArrowShape.ARROW,
};

export const MOCK_INITIAL_DATA = {
  ID: 'root-map',
  NAME: 'Main Process Map',
  DESCRIPTION: 'Overview of the core business logic.',
  NODES: [],
  LINKS: [],
  ROLES: [
    { ID: 'role-1', NAME: 'User', HEIGHT: 200, ORDER: 0 },
    { ID: 'role-2', NAME: 'System', HEIGHT: 200, ORDER: 1 },
    { ID: 'role-3', NAME: 'Administrator', HEIGHT: 200, ORDER: 2 },
  ],
  PHASES: [],
  PHASE_HEIGHT: DEFAULT_PHASE_HEIGHT,
  PAPER_SIZE: DEFAULT_PAPER_SIZE,
  MAP_NAME_STYLE: { ...DEFAULT_MAP_NAME_STYLE },
};
