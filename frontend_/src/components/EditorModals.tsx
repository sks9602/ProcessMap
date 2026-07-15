import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CornerDownRight, FolderOpen, Plus, Trash2, X } from 'lucide-react';
import type { ProcessMap, ProcessPhase, ProcessRole, ProjectInfo } from '../types/processMap';

export type ModalState = 'PROJECT_ADD' | 'PROJECT_EDIT' | 'PROJECT_OPEN' | 'MAP_ADD' | 'MAP_EDIT' | 'ROLE_MANAGER' | 'PHASE_MANAGER' | null;

interface ModalProps {
  modal: ModalState;
  project: ProjectInfo;
  projects: ProjectInfo[];
  map: ProcessMap;
  onClose: () => void;
  onSaveProject: (project: ProjectInfo) => void;
  onOpenProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onAddMap: (name: string, description: string) => void;
  onEditMap: (name: string, description: string) => void;
  onRolesChange: (roles: ProcessRole[]) => void;
  onPhasesChange: (phases: ProcessPhase[]) => void;
}

/** Provides modal CRUD screens for projects, maps, roles, and phases. */
export function EditorModals(props: ModalProps) {
  if (!props.modal) return null;
  return <div className="dialog-backdrop"><div className="management-dialog" role="dialog" aria-modal="true" aria-label={getModalTitle(props.modal)}>
    <div className="management-title"><strong>{getModalTitle(props.modal)}</strong><button type="button" title="닫기" onClick={props.onClose}><X size={18}/></button></div>
    {props.modal === 'PROJECT_ADD' || props.modal === 'PROJECT_EDIT' ? <ProjectForm initial={props.modal === 'PROJECT_EDIT' ? props.project : undefined} onSubmit={props.onSaveProject} onClose={props.onClose}/> : null}
    {props.modal === 'PROJECT_OPEN' ? <ProjectList projects={props.projects} onOpen={props.onOpenProject} onDelete={props.onDeleteProject}/> : null}
    {props.modal === 'MAP_ADD' ? <MapForm onSubmit={props.onAddMap} onClose={props.onClose}/> : null}
    {props.modal === 'MAP_EDIT' ? <MapForm initial={props.map} onSubmit={props.onEditMap} onClose={props.onClose}/> : null}
    {props.modal === 'ROLE_MANAGER' ? <RoleManager roles={props.map.roles} onSave={props.onRolesChange} onClose={props.onClose}/> : null}
    {props.modal === 'PHASE_MANAGER' ? <PhaseManager phases={props.map.phases} onSave={props.onPhasesChange} onClose={props.onClose}/> : null}
  </div></div>;
}

/** Returns the localized title for a management modal. */
function getModalTitle(modal: Exclude<ModalState, null>): string {
  const titles: Record<Exclude<ModalState, null>, string> = { PROJECT_ADD: '프로젝트 추가', PROJECT_EDIT: '프로젝트 수정', PROJECT_OPEN: '프로젝트 열기', MAP_ADD: '프로세스 맵 추가', MAP_EDIT: '프로세스 맵 정보 수정', ROLE_MANAGER: '역할 계층 관리', PHASE_MANAGER: '프로세스 단계 관리' };
  return titles[modal];
}

/** Renders project registration and modification fields. */
function ProjectForm({ initial, onSubmit, onClose }: { initial?: ProjectInfo; onSubmit: (project: ProjectInfo) => void; onClose: () => void }) {
  const [form, setForm] = useState<ProjectInfo>(initial ?? { id: crypto.randomUUID(), name: '', description: '', customer: '', startDate: '', endDate: '' });
  /** Validates and submits the project form. */
  function submit(event: FormEvent): void { event.preventDefault(); if (form.name.trim()) onSubmit({ ...form, name: form.name.trim() }); }
  return <form className="management-form" onSubmit={submit}><label>프로젝트명<input autoFocus value={form.name} onChange={(event) => setForm({ ...form, name: event.currentTarget.value })} required/></label><label>고객사<input value={form.customer} onChange={(event) => setForm({ ...form, customer: event.currentTarget.value })}/></label><div className="form-columns"><label>시작일<input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.currentTarget.value })}/></label><label>종료일<input type="date" value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.currentTarget.value })}/></label></div><label>설명<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.currentTarget.value })}/></label><ModalActions onClose={onClose}/></form>;
}

/** Renders the mock-backed project lookup list. */
function ProjectList({ projects, onOpen, onDelete }: { projects: ProjectInfo[]; onOpen: (id: string) => void; onDelete: (id: string) => void }) {
  return <div className="project-table">{projects.map((project) => <div key={project.id}><span><strong>{project.name}</strong><small>{project.customer || '고객사 미지정'} · {project.startDate || '-'} ~ {project.endDate || '-'}</small></span><button type="button" title="프로젝트 열기" onClick={() => onOpen(project.id)}><FolderOpen size={16}/></button><button type="button" title="프로젝트 삭제" className="danger-text" onClick={() => onDelete(project.id)}><Trash2 size={16}/></button></div>)}</div>;
}

/** Renders process-map registration or metadata editing fields. */
function MapForm({ initial, onSubmit, onClose }: { initial?: ProcessMap; onSubmit: (name: string, description: string) => void; onClose: () => void }) {
  const [name, setName] = useState(initial?.name ?? 'New Process Map');
  const [description, setDescription] = useState(initial?.description ?? '');
  /** Submits process-map metadata. */
  function submit(event: FormEvent): void { event.preventDefault(); if (name.trim()) onSubmit(name.trim(), description.trim()); }
  return <form className="management-form" onSubmit={submit}><label>프로세스 맵 이름<input autoFocus value={name} onChange={(event) => setName(event.currentTarget.value)} required/></label><label>설명<textarea value={description} onChange={(event) => setDescription(event.currentTarget.value)}/></label><ModalActions onClose={onClose}/></form>;
}

/** Returns the indentation depth of a role in the current hierarchy. */
function getRoleDepth(role: ProcessRole, roles: ProcessRole[]): number {
  let depth = 0;
  let parentId = role.parentId;
  const visited = new Set<string>();
  while (parentId && !visited.has(parentId)) { visited.add(parentId); depth += 1; parentId = roles.find((item) => item.id === parentId)?.parentId; }
  return depth;
}

/** Inserts a child directly after its parent's complete descendant subtree. */
function insertRoleInHierarchy(roles: ProcessRole[], role: ProcessRole): ProcessRole[] {
  if (!role.parentId) return [...roles, role];
  const parentIndex = roles.findIndex((item) => item.id === role.parentId);
  if (parentIndex < 0) return [...roles, role];
  const parentDepth = getRoleDepth(roles[parentIndex]!, roles);
  let insertIndex = parentIndex + 1;
  while (insertIndex < roles.length && getRoleDepth(roles[insertIndex]!, roles) > parentDepth) insertIndex += 1;
  return [...roles.slice(0, insertIndex), role, ...roles.slice(insertIndex)];
}

/** Renders a hierarchy-first role manager with explicit parent selection. */
function RoleManager({ roles, onSave, onClose }: { roles: ProcessRole[]; onSave: (roles: ProcessRole[]) => void; onClose: () => void }) {
  const [items, setItems] = useState(roles);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const nameInputRef = useRef<HTMLInputElement>(null);

  /** Adds a role beneath the selected parent and keeps hierarchy order visible. */
  function add(): void {
    if (!name.trim()) return;
    setItems(insertRoleInHierarchy(items, { id: crypto.randomUUID(), name: name.trim(), parentId: parentId || undefined, height: 180, color: '#FFFFFF' }));
    setName('');
    nameInputRef.current?.focus();
  }

  /** Prepares the add form for a child of the requested role. */
  function prepareChild(roleId: string): void { setParentId(roleId); setName(''); nameInputRef.current?.focus(); }

  return <div className="manager-body role-manager">
    <section className="role-create-panel"><div><strong>새 역할 등록</strong><small>상위 역할을 선택하면 해당 역할의 마지막 하위 항목 다음에 추가됩니다.</small></div><label>역할명<input ref={nameInputRef} placeholder="예: 담당자" value={name} onChange={(event) => setName(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter') add(); }}/></label><label>상위 역할<select value={parentId} onChange={(event) => setParentId(event.currentTarget.value)}><option value="">최상위 역할</option>{items.map((role) => <option key={role.id} value={role.id}>{'　'.repeat(getRoleDepth(role, items))}{role.name}</option>)}</select></label><button type="button" className="primary add-role-button" onClick={add}><Plus size={16}/> 역할 추가</button></section>
    <section className="role-tree"><div className="manager-section-title"><strong>역할 계층</strong><span>{items.length}개</span></div>{items.map((role) => { const depth = getRoleDepth(role, items); return <div className="role-tree-row" key={role.id} style={{ paddingLeft: 10 + depth * 24 }}><CornerDownRight size={depth ? 14 : 0}/><input value={role.name} aria-label={`${role.name} 역할명`} onChange={(event) => setItems(items.map((item) => item.id === role.id ? { ...item, name: event.currentTarget.value } : item))}/><input type="color" value={role.color} title="역할 배경색" onChange={(event) => setItems(items.map((item) => item.id === role.id ? { ...item, color: event.currentTarget.value } : item))}/><button type="button" title="하위 역할 추가" onClick={() => prepareChild(role.id)}><Plus size={15}/></button><button type="button" title="역할 삭제" className="danger-text" onClick={() => setItems(items.filter((item) => item.id !== role.id && item.parentId !== role.id))}><Trash2 size={15}/></button></div>; })}</section>
    <ModalActions onClose={onClose} onSave={() => onSave(items)}/>
  </div>;
}

/** Renders phase registration, editing, and deletion. */
function PhaseManager({ phases, onSave, onClose }: { phases: ProcessPhase[]; onSave: (phases: ProcessPhase[]) => void; onClose: () => void }) {
  const [items, setItems] = useState(phases);
  const [name, setName] = useState('');
  /** Adds a phase to the working collection. */
  function add(): void { if (name.trim()) { setItems([...items, { id: crypto.randomUUID(), name: name.trim(), width: 280, color: '#FFFFFF' }]); setName(''); } }
  return <div className="manager-body"><div className="manager-add"><input placeholder="새 단계명" value={name} onChange={(event) => setName(event.currentTarget.value)}/><button type="button" title="단계 추가" onClick={add}><Plus size={16}/></button></div>{items.map((phase) => <div className="manager-row" key={phase.id}><span>단계</span><input value={phase.name} onChange={(event) => setItems(items.map((item) => item.id === phase.id ? { ...item, name: event.currentTarget.value } : item))}/><input type="color" value={phase.color} title="단계 배경색" onChange={(event) => setItems(items.map((item) => item.id === phase.id ? { ...item, color: event.currentTarget.value } : item))}/><button type="button" title="단계 삭제" onClick={() => setItems(items.filter((item) => item.id !== phase.id))}><Trash2 size={15}/></button></div>)}<ModalActions onClose={onClose} onSave={() => onSave(items)}/></div>;
}

/** Renders shared cancel and save modal actions. */
function ModalActions({ onClose, onSave }: { onClose: () => void; onSave?: () => void }) {
  return <div className="modal-actions"><button type="button" onClick={onClose}>취소</button><button type={onSave ? 'button' : 'submit'} className="primary" onClick={onSave}>저장</button></div>;
}
