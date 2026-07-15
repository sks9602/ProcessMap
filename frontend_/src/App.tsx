import { useEffect, useReducer, useRef, useState } from 'react';
import type { ChangeEvent, MouseEvent } from 'react';
import { loadMockWorkspace, saveMockWorkspace } from './api/mockRepository';
import { ContextMenu } from './components/ContextMenu';
import type { ContextMenuItem } from './components/ContextMenu';
import { EditorModals } from './components/EditorModals';
import type { ModalState } from './components/EditorModals';
import { Inspector } from './components/Inspector';
import { MapNavigator } from './components/MapNavigator';
import { ProcessCanvas } from './components/ProcessCanvas';
import { StatusBar } from './components/StatusBar';
import { Toolbar } from './components/Toolbar';
import { SAMPLE_PROCESS_MAP, SAMPLE_PROJECT } from './data/sampleMap';
import { createInitialEditorState, editorReducer } from './state/editorReducer';
import type { ArrowShape, InspectorTarget, LineStyle, NodeType, Point, ProcessMap, ProcessNode, ProcessPhase, ProcessRole, ProjectInfo, ToolMode } from './types/processMap';
import { downloadText } from './utils/download';

const NODE_SIZE: Record<NodeType, { width: number; height: number }> = { UNIT_PROCESS: { width: 145, height: 48 }, UNIT_PROCESS_NO_ID: { width: 145, height: 34 }, GROUP_PROCESS: { width: 180, height: 60 }, BUSINESS_AREA: { width: 220, height: 120 }, DECISION: { width: 90, height: 70 }, TEXT: { width: 160, height: 38 }, OUTPUT: { width: 150, height: 60 }, START: { width: 42, height: 42 }, END: { width: 42, height: 42 }, HELP: { width: 42, height: 42 } };
const LABELS: Record<NodeType, string> = { UNIT_PROCESS: '단위 프로세스', UNIT_PROCESS_NO_ID: '단위 프로세스', GROUP_PROCESS: '그룹 프로세스', BUSINESS_AREA: '업무 영역', DECISION: '분기', TEXT: 'Text', OUTPUT: '출력물', START: '시작', END: '종료', HELP: '?' };

type CanvasContextTarget = { type: 'CANVAS' | 'NODE' | 'LINK' | 'ROLE' | 'PHASE'; id?: string };
interface ContextState { x: number; y: number; target: CanvasContextTarget | { type: 'MINIMAP'; id?: string }; point?: Point; }

/** Creates a temporary domain identifier. */
function id(prefix: string): string { return `${prefix}-${crypto.randomUUID()}`; }
/** Performs lightweight validation for an imported process map. */
function isMap(value: unknown): value is ProcessMap { const map = value as Partial<ProcessMap>; return Boolean(map && typeof map.id === 'string' && Array.isArray(map.nodes) && Array.isArray(map.edges) && Array.isArray(map.roles) && Array.isArray(map.phases)); }
/** Downloads the current process canvas as SVG. */
function downloadSvg(map: ProcessMap): void { const svg = document.querySelector<SVGSVGElement>('#process-map-svg'); if (svg) downloadText(`${map.name}.svg`, new XMLSerializer().serializeToString(svg), 'image/svg+xml;charset=utf-8'); }
/** Rasterizes and downloads the current SVG as a PNG. */
function downloadPng(map: ProcessMap): void { const svg = document.querySelector<SVGSVGElement>('#process-map-svg'); if (!svg) return; const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })); const image = new Image(); image.onload = () => { const canvas = document.createElement('canvas'); canvas.width = svg.viewBox.baseVal.width; canvas.height = svg.viewBox.baseVal.height; canvas.getContext('2d')?.drawImage(image, 0, 0); URL.revokeObjectURL(url); const link = document.createElement('a'); link.download = `${map.name}.png`; link.href = canvas.toDataURL(); link.click(); }; image.src = url; }

/** Composes the mock-backed, prototype-compatible process-map editor. */
export function App() {
  const [initialWorkspace] = useState(loadMockWorkspace);
  const [projects, setProjects] = useState<ProjectInfo[]>(initialWorkspace.projects.length ? initialWorkspace.projects : [SAMPLE_PROJECT]);
  const [activeProjectId, setActiveProjectId] = useState(initialWorkspace.activeProjectId || SAMPLE_PROJECT.id);
  const [maps, setMaps] = useState<ProcessMap[]>(initialWorkspace.maps.length ? initialWorkspace.maps : [SAMPLE_PROCESS_MAP]);
  const initialMap = initialWorkspace.maps[0] ?? SAMPLE_PROCESS_MAP;
  const [activeMapId, setActiveMapId] = useState(initialMap.id);
  const [state, dispatch] = useReducer(editorReducer, initialMap, createInitialEditorState);
  const [inspectorTarget, setInspectorTarget] = useState<InspectorTarget>(null);
  const [lineStyle, setLineStyle] = useState<LineStyle>('SOLID'); const [marker, setMarker] = useState<ArrowShape>('ARROW');
  const [modal, setModal] = useState<ModalState>(null); const [contextMenu, setContextMenu] = useState<ContextState | null>(null);
  const [objectListOpen, setObjectListOpen] = useState(false); const [authMessage, setAuthMessage] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const project = projects.find((item) => item.id === activeProjectId) ?? projects[0] ?? SAMPLE_PROJECT;

  /** Synchronizes active diagram edits into the map collection. */
  useEffect(function syncActiveMap() { setMaps((current) => current.map((map) => map.id === state.map.id ? state.map : map)); }, [state.map]);
  /** Persists the offline workspace while no backend is available. */
  useEffect(function persistMockWorkspace() { saveMockWorkspace({ projects, activeProjectId, maps }); }, [projects, activeProjectId, maps]);
  /** Registers Delete and Escape editor shortcuts. */
  useEffect(function registerKeyboard() {
    /** Handles supported application-level keyboard shortcuts. */
    function handleKey(event: KeyboardEvent): void { const editing = (event.target as HTMLElement | null)?.matches('input, textarea, select'); if (!editing && (event.key === 'Delete' || event.key === 'Backspace')) dispatch({ type: 'DELETE_SELECTION' }); if (event.key === 'Escape') { dispatch({ type: 'SET_TOOL', tool: 'SELECT' }); setInspectorTarget(null); setContextMenu(null); } }
    window.addEventListener('keydown', handleKey); return () => window.removeEventListener('keydown', handleKey);
  }, []);

  /** Switches to another process map. */
  function selectMap(mapId: string): void { const map = maps.find((item) => item.id === mapId); if (map) { setActiveMapId(mapId); dispatch({ type: 'REPLACE_MAP', map }); setInspectorTarget(null); } }
  /** Reorders maps and automatically derives their displayed sequence numbers. */
  function reorderMaps(from: number, to: number): void { setMaps((current) => { const next = [...current]; const [moved] = next.splice(from, 1); if (moved) next.splice(to, 0, moved); return next; }); }
  /** Toggles Process ID visibility in the active map and collection. */
  function toggleProcessIds(mapId: string): void { const map = maps.find((item) => item.id === mapId); if (!map) return; const next = { ...map, hideProcessId: !map.hideProcessId }; setMaps((current) => current.map((item) => item.id === mapId ? next : item)); if (mapId === activeMapId) dispatch({ type: 'REPLACE_MAP', map: next }); }
  /** Adds a new A4 process map from modal metadata. */
  function addMap(name: string, description: string): void { const map: ProcessMap = { id: id('MAP'), name, description, version: 1, paperSize: 'A4', paperOrientation: 'LANDSCAPE', roleHeaderWidth: 68, phaseHeaderHeight: 36, showRulers: true, phases: [{ id: id('PHASE'), name: '프로세스 단계', width: 1055, color: '#FFFFFF' }], roles: [{ id: id('ROLE'), name: 'Role', height: 758, color: '#FFFFFF' }], nodes: [], edges: [] }; setMaps((current) => [...current, map]); setActiveMapId(map.id); dispatch({ type: 'REPLACE_MAP', map }); setModal(null); }
  /** Duplicates one process map with new stable identifiers at the map level. */
  function duplicateMap(mapId: string): void { const map = maps.find((item) => item.id === mapId); if (!map) return; const copy = { ...structuredClone(map), id: id('MAP'), name: `${map.name} Copy` }; setMaps((current) => [...current, copy]); }
  /** Deletes a map while keeping at least one editable map. */
  function deleteMap(mapId: string): void { if (maps.length <= 1) { setAuthMessage('최소 한 개의 Process Map은 유지해야 합니다.'); return; } const next = maps.filter((map) => map.id !== mapId); setMaps(next); if (activeMapId === mapId) { setActiveMapId(next[0]!.id); dispatch({ type: 'REPLACE_MAP', map: next[0]! }); } }

  /** Creates a process object at an A4 diagram coordinate. */
  function addNode(type: NodeType, point: Point): void { const size = NODE_SIZE[type]; const node: ProcessNode = { id: id('NODE'), type, label: LABELS[type], description: '', processId: type === 'UNIT_PROCESS' ? `P-${String(state.map.nodes.length + 1).padStart(3, '0')}` : undefined, x: point.x - size.width / 2, y: point.y - size.height / 2, ...size, fill: '#FFFFFF', stroke: '#64748B', textColor: '#1F2937' }; dispatch({ type: 'ADD_NODE', node }); }
  /** Starts or completes a connection using current style defaults. */
  function connectNode(nodeId: string): void { if (!state.connectionSourceId) { dispatch({ type: 'START_CONNECTION', nodeId }); return; } if (state.connectionSourceId === nodeId) return; dispatch({ type: 'ADD_EDGE', edge: { id: id('EDGE'), sourceId: state.connectionSourceId, targetId: nodeId, label: '', linkType: state.tool === 'CONNECT_STRAIGHT' ? 'STRAIGHT' : 'ELBOW', lineStyle, startMarker: 'NONE', endMarker: marker, color: '#64748B' } }); }
  /** Applies a toolbar color to all selected nodes. */
  function colorSelection(property: 'fill' | 'stroke' | 'textColor', color: string): void { state.selection.nodeIds.forEach((nodeId) => dispatch({ type: 'UPDATE_NODE', nodeId, changes: { [property]: color } })); }
  /** Updates one role in the active map. */
  function updateRole(roleId: string, changes: Partial<ProcessRole>): void { dispatch({ type: 'REPLACE_MAP', map: { ...state.map, roles: state.map.roles.map((role) => role.id === roleId ? { ...role, ...changes } : role) } }); }
  /** Updates one phase in the active map. */
  function updatePhase(phaseId: string, changes: Partial<ProcessPhase>): void { dispatch({ type: 'REPLACE_MAP', map: { ...state.map, phases: state.map.phases.map((phase) => phase.id === phaseId ? { ...phase, ...changes } : phase) } }); }
  /** Saves a project registration or modification in the mock repository. */
  function saveProject(next: ProjectInfo): void { setProjects((current) => [...current.filter((item) => item.id !== next.id), next]); setActiveProjectId(next.id); setModal(null); }
  /** Opens one locally stored project. */
  function openProject(projectId: string): void { setActiveProjectId(projectId); setModal(null); }
  /** Deletes a locally stored project unless it is the only remaining entry. */
  function deleteProject(projectId: string): void { if (projects.length <= 1) return; const next = projects.filter((item) => item.id !== projectId); setProjects(next); if (activeProjectId === projectId) setActiveProjectId(next[0]!.id); }

  /** Executes a named ribbon action. */
  function handleAction(action: string): void {
    const alignment = action.startsWith('ALIGN_') ? action.slice(6) as 'LEFT' | 'CENTER' | 'RIGHT' | 'TOP' | 'MIDDLE' | 'BOTTOM' : null; if (alignment) { dispatch({ type: 'ALIGN_NODES', axis: alignment }); return; }
    const modalByAction: Partial<Record<string, ModalState>> = { PROJECT_ADD: 'PROJECT_ADD', PROJECT_EDIT: 'PROJECT_EDIT', PROJECT_OPEN: 'PROJECT_OPEN', MAP_ADD: 'MAP_ADD', ROLE_ADD: 'ROLE_MANAGER', PHASE_ADD: 'PHASE_MANAGER' }; if (modalByAction[action]) { setModal(modalByAction[action]!); return; }
    if (action === 'OBJECT_LIST') setObjectListOpen((open) => !open); else if (action === 'SVG') downloadSvg(state.map); else if (action === 'PNG') downloadPng(state.map); else if (action === 'UPLOAD') uploadRef.current?.click(); else if (action === 'DOWNLOAD') downloadText(`${state.map.name}.json`, JSON.stringify(state.map, null, 2), 'application/json'); else if (action === 'LOGIN') setAuthMessage('로그인은 백엔드 인증 API 연결 전 mock 화면입니다.'); else if (action === 'SIGNUP') setAuthMessage('회원가입은 백엔드 회원 API 연결 전 mock 화면입니다.');
  }

  /** Opens a context menu for the central canvas. */
  function openCanvasContext(event: MouseEvent, target: CanvasContextTarget, point: Point): void { setContextMenu({ x: event.clientX, y: event.clientY, target, point }); }
  /** Opens a context menu for a map card. */
  function openMapContext(event: MouseEvent, mapId?: string): void { event.preventDefault(); setContextMenu({ x: event.clientX, y: event.clientY, target: { type: 'MINIMAP', id: mapId } }); }
  /** Builds the prototype-equivalent actions for the current context target. */
  function getContextItems(): ContextMenuItem[] {
    if (!contextMenu) return []; const { target, point = { x: 200, y: 120 } } = contextMenu;
    if (target.type === 'MINIMAP') return target.id ? [{ label: '프로세스 맵 복제', action: () => duplicateMap(target.id!) }, { separator: true, label: '' }, { label: '프로세스 맵 삭제', danger: true, action: () => deleteMap(target.id!) }] : [{ label: '프로세스 맵 추가', action: () => setModal('MAP_ADD') }];
    if (target.type === 'CANVAS') return ([['UNIT_PROCESS', '단위 프로세스(ID) 추가'], ['UNIT_PROCESS_NO_ID', '단위 프로세스(No ID) 추가'], ['GROUP_PROCESS', '그룹 프로세스 추가'], ['BUSINESS_AREA', '업무 영역 추가'], ['DECISION', '분기 추가'], ['TEXT', 'Text 추가'], ['OUTPUT', '출력물 추가'], ['START', '시작 추가'], ['END', '종료 추가'], ['HELP', '도움말 추가']] as Array<[NodeType, string]>).map(([type, label]) => ({ label, action: () => addNode(type, point) }));
    if (target.type === 'NODE' && target.id) return [{ label: '속성 열기', action: () => { dispatch({ type: 'SELECT_NODE', nodeId: target.id! }); setInspectorTarget({ kind: 'NODE', id: target.id! }); } }, { label: '테두리색: 파랑', action: () => dispatch({ type: 'UPDATE_NODE', nodeId: target.id!, changes: { stroke: '#2563EB' } }) }, { label: '배경색: 연한 파랑', action: () => dispatch({ type: 'UPDATE_NODE', nodeId: target.id!, changes: { fill: '#EFF6FF' } }) }, { separator: true, label: '' }, { label: '객체 삭제', danger: true, action: () => { dispatch({ type: 'SELECT_NODE', nodeId: target.id! }); dispatch({ type: 'DELETE_SELECTION' }); } }];
    if (target.type === 'LINK' && target.id) return [{ label: '직선 연결선', action: () => dispatch({ type: 'UPDATE_EDGE', edgeId: target.id!, changes: { linkType: 'STRAIGHT', controlPoints: undefined } }) }, { label: '꺾은 연결선', action: () => dispatch({ type: 'UPDATE_EDGE', edgeId: target.id!, changes: { linkType: 'ELBOW', controlPoints: undefined } }) }, { separator: true, label: '' }, { label: '실선', action: () => dispatch({ type: 'UPDATE_EDGE', edgeId: target.id!, changes: { lineStyle: 'SOLID' } }) }, { label: '대시', action: () => dispatch({ type: 'UPDATE_EDGE', edgeId: target.id!, changes: { lineStyle: 'DASHED' } }) }, { label: '점선', action: () => dispatch({ type: 'UPDATE_EDGE', edgeId: target.id!, changes: { lineStyle: 'DOTTED' } }) }, { separator: true, label: '' }, { label: '연결선 삭제', danger: true, action: () => { dispatch({ type: 'SELECT_EDGE', edgeId: target.id! }); dispatch({ type: 'DELETE_SELECTION' }); } }];
    if (target.type === 'ROLE' && target.id) return [{ label: '역할 속성 열기', action: () => setInspectorTarget({ kind: 'ROLE', id: target.id! }) }, { label: '역할 관리', action: () => setModal('ROLE_MANAGER') }, { label: '역할 삭제', danger: true, action: () => dispatch({ type: 'REPLACE_MAP', map: { ...state.map, roles: state.map.roles.filter((role) => role.id !== target.id && role.parentId !== target.id) } }) }];
    if (target.type === 'PHASE' && target.id) return [{ label: '단계 속성 열기', action: () => setInspectorTarget({ kind: 'PHASE', id: target.id! }) }, { label: '단계 관리', action: () => setModal('PHASE_MANAGER') }, { label: '단계 삭제', danger: true, action: () => dispatch({ type: 'REPLACE_MAP', map: { ...state.map, phases: state.map.phases.filter((phase) => phase.id !== target.id) } }) }]; return [];
  }

  /** Imports one process-map JSON document into the mock collection. */
  async function upload(event: ChangeEvent<HTMLInputElement>): Promise<void> { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (!file) return; try { const map: unknown = JSON.parse(await file.text()); if (!isMap(map)) throw new Error('올바른 Process Map JSON이 아닙니다.'); setMaps((current) => [...current.filter((item) => item.id !== map.id), map]); setActiveMapId(map.id); dispatch({ type: 'REPLACE_MAP', map }); } catch (error) { setAuthMessage(error instanceof Error ? error.message : '파일을 읽지 못했습니다.'); } }

  return <div className="app-shell">
    <Toolbar projectName={project.name} projectMeta={`${project.customer || '고객사 미지정'} · ${project.startDate || '-'} ~ ${project.endDate || '-'}`} activeTool={state.tool} lineStyle={lineStyle} marker={marker} paperSize={state.map.paperSize ?? 'A4'} paperOrientation={state.map.paperOrientation ?? 'LANDSCAPE'} zoom={state.zoom} showRulers={state.map.showRulers ?? true} onToolChange={(tool: ToolMode) => dispatch({ type: 'SET_TOOL', tool })} onLineStyleChange={(style) => { setLineStyle(style); if (state.selection.edgeId) dispatch({ type: 'UPDATE_EDGE', edgeId: state.selection.edgeId, changes: { lineStyle: style } }); }} onMarkerChange={(shape) => { setMarker(shape); if (state.selection.edgeId) dispatch({ type: 'UPDATE_EDGE', edgeId: state.selection.edgeId, changes: { endMarker: shape } }); }} onPaperChange={(paperSize, paperOrientation) => dispatch({ type: 'REPLACE_MAP', map: { ...state.map, paperSize, paperOrientation } })} onZoomChange={(zoom) => dispatch({ type: 'SET_ZOOM', zoom })} onToggleRulers={() => dispatch({ type: 'REPLACE_MAP', map: { ...state.map, showRulers: !(state.map.showRulers ?? true) } })} onColorChange={colorSelection} onAction={handleAction}/>
    <input ref={uploadRef} className="sr-only" type="file" accept="application/json,.json" onChange={upload}/>
    <main className={`workspace ${inspectorTarget ? 'with-inspector' : ''}`}>
      <MapNavigator maps={maps} activeMapId={activeMapId} onSelectMap={selectMap} onAddMap={() => setModal('MAP_ADD')} onEditMap={(mapId) => { selectMap(mapId); setModal('MAP_EDIT'); }} onToggleIds={toggleProcessIds} onReorder={reorderMaps} onContextMenu={openMapContext}/>
      <ProcessCanvas map={state.map} tool={state.tool} selectedNodeIds={state.selection.nodeIds} selectedEdgeId={state.selection.edgeId} connectionSourceId={state.connectionSourceId} zoom={state.zoom} onAddNode={addNode} onMoveNode={(nodeId, point) => dispatch({ type: 'MOVE_NODE', nodeId, point })} onSelectNode={(nodeId, additive) => dispatch({ type: 'SELECT_NODE', nodeId, additive })} onSelectEdge={(edgeId) => dispatch({ type: 'SELECT_EDGE', edgeId })} onConnectNode={connectNode} onInspect={setInspectorTarget} onUpdateEdge={(edgeId, changes) => dispatch({ type: 'UPDATE_EDGE', edgeId, changes })} onResizeRole={(roleId, height) => updateRole(roleId, { height })} onResizePhase={(phaseId, width) => updatePhase(phaseId, { width })} onLayoutChange={(changes) => dispatch({ type: 'REPLACE_MAP', map: { ...state.map, ...changes } })} onContextMenu={openCanvasContext}/>
      <Inspector map={state.map} target={inspectorTarget} onClose={() => setInspectorTarget(null)} onDelete={() => { dispatch({ type: 'DELETE_SELECTION' }); setInspectorTarget(null); }} onNodeChange={(nodeId, changes) => dispatch({ type: 'UPDATE_NODE', nodeId, changes })} onEdgeChange={(edgeId, changes) => dispatch({ type: 'UPDATE_EDGE', edgeId, changes })} onRoleChange={updateRole} onPhaseChange={updatePhase}/>
      {objectListOpen && <aside className="object-list"><div><strong>프로세스 목록</strong><button type="button" onClick={() => setObjectListOpen(false)}>×</button></div>{state.map.nodes.map((node) => <button key={node.id} type="button" onClick={() => dispatch({ type: 'SELECT_NODE', nodeId: node.id })}><span>{node.type}</span>{node.label}</button>)}</aside>}
      {authMessage && <div className="dialog-backdrop" onClick={() => setAuthMessage(null)}><div className="dialog" onClick={(event) => event.stopPropagation()}><strong>안내</strong><p>{authMessage}</p><button type="button" onClick={() => setAuthMessage(null)}>확인</button></div></div>}
    </main>
    <StatusBar statusMessage={state.statusMessage} saveState={state.saveState} nodeCount={state.map.nodes.length} edgeCount={state.map.edges.length}/>
    <EditorModals modal={modal} project={project} projects={projects} map={state.map} onClose={() => setModal(null)} onSaveProject={saveProject} onOpenProject={openProject} onDeleteProject={deleteProject} onAddMap={addMap} onEditMap={(name, description) => { dispatch({ type: 'REPLACE_MAP', map: { ...state.map, name, description } }); setModal(null); }} onRolesChange={(roles) => { dispatch({ type: 'REPLACE_MAP', map: { ...state.map, roles } }); setModal(null); }} onPhasesChange={(phases) => { dispatch({ type: 'REPLACE_MAP', map: { ...state.map, phases } }); setModal(null); }}/>
    {contextMenu && <ContextMenu x={contextMenu.x} y={contextMenu.y} items={getContextItems()} onClose={() => setContextMenu(null)}/>} 
  </div>;
}
