import { Trash2, X } from 'lucide-react';
import type { ChangeEvent } from 'react';
import type { InspectorTarget, ProcessEdge, ProcessMap, ProcessNode, ProcessPhase, ProcessRole } from '../types/processMap';

interface InspectorProps {
  map: ProcessMap; target: InspectorTarget; onClose: () => void; onDelete: () => void;
  onNodeChange: (id: string, changes: Partial<ProcessNode>) => void;
  onEdgeChange: (id: string, changes: Partial<ProcessEdge>) => void;
  onRoleChange: (id: string, changes: Partial<ProcessRole>) => void;
  onPhaseChange: (id: string, changes: Partial<ProcessPhase>) => void;
}

/** Renders a named inspector input. */
function Field({ label, name, value, type = 'text', onChange }: { label: string; name: string; value: string | number; type?: 'text' | 'number' | 'color'; onChange: (event: ChangeEvent<HTMLInputElement>) => void }) {
  return <label className="field"><span>{label}</span><input name={name} type={type} value={value} onChange={onChange} /></label>;
}

/** Renders the object property panel opened by a canvas double click. */
export function Inspector({ map, target, onClose, onDelete, onNodeChange, onEdgeChange, onRoleChange, onPhaseChange }: InspectorProps) {
  if (!target) return null;
  const node = target.kind === 'NODE' ? map.nodes.find((item) => item.id === target.id) : undefined;
  const edge = target.kind === 'EDGE' ? map.edges.find((item) => item.id === target.id) : undefined;
  const role = target.kind === 'ROLE' ? map.roles.find((item) => item.id === target.id) : undefined;
  const phase = target.kind === 'PHASE' ? map.phases.find((item) => item.id === target.id) : undefined;

  /** Applies node input changes. */
  function handleNode(event: ChangeEvent<HTMLInputElement>): void { if (node) onNodeChange(node.id, { [event.currentTarget.name]: event.currentTarget.type === 'number' ? Number(event.currentTarget.value) : event.currentTarget.value }); }
  /** Applies edge input changes. */
  function handleEdge(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>): void { if (edge) onEdgeChange(edge.id, { [event.currentTarget.name]: event.currentTarget.value }); }
  /** Applies role input changes. */
  function handleRole(event: ChangeEvent<HTMLInputElement>): void { if (role) onRoleChange(role.id, { [event.currentTarget.name]: event.currentTarget.type === 'number' ? Number(event.currentTarget.value) : event.currentTarget.value }); }
  /** Applies phase input changes. */
  function handlePhase(event: ChangeEvent<HTMLInputElement>): void { if (phase) onPhaseChange(phase.id, { [event.currentTarget.name]: event.currentTarget.type === 'number' ? Number(event.currentTarget.value) : event.currentTarget.value }); }

  return (
    <aside className="inspector-panel" aria-label="객체 속성">
      <div className="inspector-header"><strong>PROCESS INFO</strong><button type="button" title="닫기" onClick={onClose}><X size={17}/></button></div>
      <div className="inspector-content">
        <div className="inspector-title-row"><h3>{node?.type.replaceAll('_', ' ') ?? (edge ? 'CONNECTION' : role ? 'ROLE' : 'PHASE')}</h3>{(node || edge) && <button type="button" className="danger-icon" title="삭제" onClick={onDelete}><Trash2 size={16}/></button>}</div>
        {node && <>
          <Field label="Name" name="label" value={node.label} onChange={handleNode}/><Field label="Process ID" name="processId" value={node.processId ?? ''} onChange={handleNode}/><Field label="URL" name="url" value={node.url ?? ''} onChange={handleNode}/>
          <label className="field"><span>Description</span><textarea value={node.description} onChange={(event) => onNodeChange(node.id, { description: event.currentTarget.value })}/></label>
          <h4>Colors</h4><Field label="Fill Color" name="fill" type="color" value={node.fill} onChange={handleNode}/><Field label="Border Color" name="stroke" type="color" value={node.stroke} onChange={handleNode}/><Field label="Text Color" name="textColor" type="color" value={node.textColor} onChange={handleNode}/>
          <h4>Geometry</h4><div className="field-grid"><Field label="X" name="x" type="number" value={Math.round(node.x)} onChange={handleNode}/><Field label="Y" name="y" type="number" value={Math.round(node.y)} onChange={handleNode}/><Field label="Width" name="width" type="number" value={node.width} onChange={handleNode}/><Field label="Height" name="height" type="number" value={node.height} onChange={handleNode}/></div>
        </>}
        {edge && <>
          <Field label="Label" name="label" value={edge.label} onChange={handleEdge}/>
          <label className="field"><span>Connector</span><select name="linkType" value={edge.linkType} onChange={handleEdge}><option value="STRAIGHT">직선</option><option value="ELBOW">꺾은선</option></select></label>
          <label className="field"><span>Line Style</span><select name="lineStyle" value={edge.lineStyle} onChange={handleEdge}><option value="SOLID">실선</option><option value="DOTTED">점선</option><option value="DASHED">대시</option></select></label>
          <label className="field"><span>End Marker</span><select name="endMarker" value={edge.endMarker} onChange={handleEdge}><option value="ARROW">작은 화살표</option><option value="TRIANGLE_FILLED">채운 세모</option><option value="TRIANGLE_EMPTY">빈 세모</option><option value="CIRCLE">동그라미</option><option value="NONE">없음</option></select></label>
          <Field label="Color" name="color" type="color" value={edge.color} onChange={handleEdge}/>
        </>}
        {role && <><Field label="Role Name" name="name" value={role.name} onChange={handleRole}/><Field label="Lane Height" name="height" type="number" value={role.height} onChange={handleRole}/><Field label="Background" name="color" type="color" value={role.color} onChange={handleRole}/></>}
        {phase && <><Field label="Phase Name" name="name" value={phase.name} onChange={handlePhase}/><Field label="Phase Width" name="width" type="number" value={phase.width} onChange={handlePhase}/><Field label="Background" name="color" type="color" value={phase.color} onChange={handlePhase}/></>}
      </div>
    </aside>
  );
}
