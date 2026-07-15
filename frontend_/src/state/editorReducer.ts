import type { EditorAction, EditorState, ProcessMap, ProcessNode } from '../types/processMap';
import { clamp } from '../utils/geometry';

/** Creates the initial editor state from a process-map snapshot. */
export function createInitialEditorState(map: ProcessMap): EditorState {
  return { map, tool: 'SELECT', selection: { nodeIds: [], edgeId: null }, connectionSourceId: null, zoom: 1, statusMessage: '편집 준비 완료', saveState: 'IDLE' };
}

/** Aligns all selected nodes around a shared edge or center. */
function alignNodes(nodes: ProcessNode[], selectedIds: string[], axis: Extract<EditorAction, { type: 'ALIGN_NODES' }>['axis']): ProcessNode[] {
  const selected = nodes.filter((node) => selectedIds.includes(node.id));
  if (selected.length < 2) return nodes;
  const left = Math.min(...selected.map((node) => node.x));
  const right = Math.max(...selected.map((node) => node.x + node.width));
  const top = Math.min(...selected.map((node) => node.y));
  const bottom = Math.max(...selected.map((node) => node.y + node.height));
  const center = (left + right) / 2;
  const middle = (top + bottom) / 2;
  return nodes.map((node) => {
    if (!selectedIds.includes(node.id)) return node;
    if (axis === 'LEFT') return { ...node, x: left };
    if (axis === 'CENTER') return { ...node, x: center - node.width / 2 };
    if (axis === 'RIGHT') return { ...node, x: right - node.width };
    if (axis === 'TOP') return { ...node, y: top };
    if (axis === 'MIDDLE') return { ...node, y: middle - node.height / 2 };
    return { ...node, y: bottom - node.height };
  });
}

/** Applies one immutable editor transition. */
export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'SET_TOOL': return { ...state, tool: action.tool, connectionSourceId: null, statusMessage: action.tool.startsWith('CONNECT') ? '시작 객체와 종료 객체를 차례로 선택하세요.' : '도구가 변경되었습니다.' };
    case 'SELECT_NODE': {
      if (!action.nodeId) return { ...state, selection: { nodeIds: [], edgeId: null } };
      const nodeIds = action.additive
        ? (state.selection.nodeIds.includes(action.nodeId) ? state.selection.nodeIds.filter((id) => id !== action.nodeId) : [...state.selection.nodeIds, action.nodeId])
        : [action.nodeId];
      return { ...state, selection: { nodeIds, edgeId: null } };
    }
    case 'SELECT_EDGE': return { ...state, selection: { nodeIds: [], edgeId: action.edgeId } };
    case 'ADD_NODE': return { ...state, map: { ...state.map, nodes: [...state.map.nodes, action.node] }, selection: { nodeIds: [action.node.id], edgeId: null }, tool: 'SELECT', statusMessage: `${action.node.label} 객체를 추가했습니다.` };
    case 'MOVE_NODE': return { ...state, map: { ...state.map, nodes: state.map.nodes.map((node) => node.id === action.nodeId ? { ...node, ...action.point } : node) } };
    case 'UPDATE_NODE': return { ...state, map: { ...state.map, nodes: state.map.nodes.map((node) => node.id === action.nodeId ? { ...node, ...action.changes } : node) } };
    case 'ADD_EDGE': return { ...state, map: { ...state.map, edges: [...state.map.edges, action.edge] }, selection: { nodeIds: [], edgeId: action.edge.id }, connectionSourceId: null, statusMessage: '연결선을 추가했습니다.' };
    case 'UPDATE_EDGE': return { ...state, map: { ...state.map, edges: state.map.edges.map((edge) => edge.id === action.edgeId ? { ...edge, ...action.changes } : edge) } };
    case 'START_CONNECTION': return { ...state, connectionSourceId: action.nodeId, statusMessage: '연결할 종료 객체를 선택하세요.' };
    case 'ALIGN_NODES': return { ...state, map: { ...state.map, nodes: alignNodes(state.map.nodes, state.selection.nodeIds, action.axis) } };
    case 'DELETE_SELECTION': {
      const selected = new Set(state.selection.nodeIds);
      return { ...state, map: { ...state.map, nodes: state.map.nodes.filter((node) => !selected.has(node.id)), edges: state.map.edges.filter((edge) => edge.id !== state.selection.edgeId && !selected.has(edge.sourceId) && !selected.has(edge.targetId)) }, selection: { nodeIds: [], edgeId: null }, statusMessage: '선택한 객체를 삭제했습니다.' };
    }
    case 'SET_ZOOM': return { ...state, zoom: clamp(action.zoom, 0.55, 1.8) };
    case 'REPLACE_MAP': return { ...createInitialEditorState(action.map), statusMessage: '프로세스 맵을 열었습니다.' };
    case 'SET_SAVE_STATE': return { ...state, saveState: action.saveState, statusMessage: action.message };
    default: return state;
  }
}
