import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical,
  ArrowDownToLine, ArrowUpFromLine, FilePlus2, FolderOpen, GitFork, HelpCircle, ImageDown,
  List, LogIn, Minus, Palette, Pencil, Plus, RotateCw, Ruler, Square, TextCursorInput, UserPlus, Users, Waypoints,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { ArrowShape, LineStyle, NodeType, PaperOrientation, PaperSize, ToolMode } from '../types/processMap';

interface ToolbarProps {
  projectName: string;
  projectMeta?: string;
  activeTool: ToolMode;
  lineStyle: LineStyle;
  marker: ArrowShape;
  paperSize: PaperSize;
  paperOrientation: PaperOrientation;
  zoom: number;
  showRulers: boolean;
  onToolChange: (tool: ToolMode) => void;
  onLineStyleChange: (style: LineStyle) => void;
  onMarkerChange: (marker: ArrowShape) => void;
  onPaperChange: (size: PaperSize, orientation: PaperOrientation) => void;
  onZoomChange: (zoom: number) => void;
  onToggleRulers: () => void;
  onAction: (action: string) => void;
  onColorChange: (property: 'fill' | 'stroke' | 'textColor', color: string) => void;
}

interface RibbonButtonProps { label: string; icon: ComponentType<{ size?: number }>; active?: boolean; onClick: () => void; }

/** Renders one compact ribbon button with a native tooltip and accessible name. */
function RibbonButton({ label, icon: Icon, active, onClick }: RibbonButtonProps) {
  return <button type="button" className="ribbon-button" data-active={active} title={label} aria-label={label} onClick={onClick}><Icon size={17}/></button>;
}

/** Renders a compact labeled ribbon group. */
function RibbonGroup({ label, layout = 'row', children }: { label: string; layout?: 'row' | 'grid' | 'stack'; children: React.ReactNode }) {
  return <div className="ribbon-group" data-layout={layout} data-group={label}><div className="ribbon-controls">{children}</div><span className="ribbon-label">{label}</span></div>;
}

/** Draws the prototype unit-process icon including its ID header. */
function UnitProcessIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2.5" y="4" width="19" height="16" rx="2"/><line x1="2.5" y1="9" x2="21.5" y2="9"/></svg>; }
/** Draws a unit-process icon without an ID header. */
function UnitNoIdIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2.5" y="5" width="19" height="14" rx="2"/></svg>; }
/** Draws a reusable group-process icon. */
function GroupProcessIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="3" width="20" height="18" rx="2"/><rect x="8" y="8" width="8" height="8"/><path d="M12 9v6M9 12h6"/></svg>; }
/** Draws a dashed business-area container icon. */
function BusinessAreaIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="3" width="20" height="18" rx="2" strokeDasharray="4 2"/><rect x="6" y="7" width="4" height="4"/><rect x="14" y="13" width="4" height="4"/></svg>; }
/** Draws a document output icon with a curved lower edge. */
function OutputIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 3h16v15c-3-3-5 3-8 0s-5 3-8 0V3z"/></svg>; }
/** Draws an orthogonal elbow connector icon. */
function ElbowIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 4v8h15v8"/><path d="m15 17 3 3 3-3"/></svg>; }
/** Draws a diagonal straight connector icon. */
function StraightIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 19 19 4"/><path d="m14 4 5 0 0 5"/></svg>; }
/** Draws the prototype chevron phase icon. */
function PhaseIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 4h16l4 8-4 8H2z"/></svg>; }
/** Draws the prototype branching object icon. */
function DecisionIcon({ size = 17 }: { size?: number }) { return <GitFork size={size}/>; }
/** Draws a start icon with a play glyph inside its circle. */
function StartIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z" fill="currentColor" stroke="none"/></svg>; }
/** Draws an end icon with a stop glyph inside its circle. */
function EndIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><rect x="9" y="9" width="6" height="6" fill="currentColor" stroke="none"/></svg>; }
/** Draws a thin prototype arrow end marker. */
function ArrowMarkerIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 12h16M15 8l4 4-4 4"/></svg>; }
/** Draws a filled triangle end marker on a connector line. */
function FilledTriangleMarkerIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M3 12h12" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="m20 12-7-5v10z"/></svg>; }
/** Draws an empty triangle end marker on a connector line. */
function EmptyTriangleMarkerIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 12h10"/><path d="m20 12-7-5v10z"/></svg>; }
/** Draws a circular end marker on a connector line. */
function CircleMarkerIcon({ size = 17 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 12h11"/><circle cx="18" cy="12" r="3" fill="currentColor"/></svg>; }

const OBJECTS: ReadonlyArray<{ type: NodeType; label: string; icon: ComponentType<{ size?: number }> }> = [
  { type: 'UNIT_PROCESS', label: '단위 프로세스(ID)', icon: UnitProcessIcon },
  { type: 'UNIT_PROCESS_NO_ID', label: '단위 프로세스(No ID)', icon: UnitNoIdIcon },
  { type: 'GROUP_PROCESS', label: '그룹 프로세스', icon: GroupProcessIcon },
  { type: 'BUSINESS_AREA', label: '업무 영역', icon: BusinessAreaIcon },
  { type: 'DECISION', label: '분기', icon: DecisionIcon },
  { type: 'TEXT', label: '텍스트', icon: TextCursorInput },
  { type: 'OUTPUT', label: '출력물', icon: OutputIcon },
  { type: 'START', label: '시작', icon: StartIcon },
  { type: 'END', label: '종료', icon: EndIcon },
  { type: 'HELP', label: '도움말', icon: HelpCircle },
];

/** Renders the compact prototype-aligned editing ribbon. */
export function Toolbar(props: ToolbarProps) {
  const { projectName, projectMeta = 'Backend 연결 전 Mock 조회', activeTool, lineStyle, marker, paperSize, paperOrientation, zoom, showRulers, onToolChange, onLineStyleChange, onMarkerChange, onPaperChange, onZoomChange, onToggleRulers, onAction, onColorChange } = props;
  return <header className="toolbar" aria-label="프로세스 맵 도구 모음">
    <div className="project-lockup"><span className="project-mark"><Waypoints size={17}/></span><span><strong>{projectName}</strong><small>{projectMeta}</small></span></div>
    <RibbonGroup label="PROJECT"><RibbonButton label="프로젝트 추가" icon={FilePlus2} onClick={() => onAction('PROJECT_ADD')}/><RibbonButton label="프로젝트 수정" icon={Pencil} onClick={() => onAction('PROJECT_EDIT')}/><RibbonButton label="프로젝트 열기" icon={FolderOpen} onClick={() => onAction('PROJECT_OPEN')}/></RibbonGroup>
    <RibbonGroup label="PROCESS"><RibbonButton label="프로세스 맵 추가" icon={FilePlus2} onClick={() => onAction('MAP_ADD')}/><RibbonButton label="역할 관리" icon={Users} onClick={() => onAction('ROLE_ADD')}/><RibbonButton label="단계 관리" icon={PhaseIcon} onClick={() => onAction('PHASE_ADD')}/></RibbonGroup>
    <RibbonGroup label="OBJECT" layout="grid">{OBJECTS.map(({ type, label, icon }) => <RibbonButton key={type} label={label} icon={icon} active={activeTool === `CREATE_${type}`} onClick={() => onToolChange(`CREATE_${type}`)}/>)}</RibbonGroup>
    <RibbonGroup label="CONNECT" layout="stack"><RibbonButton label="직선 연결선" icon={StraightIcon} active={activeTool === 'CONNECT_STRAIGHT'} onClick={() => onToolChange('CONNECT_STRAIGHT')}/><RibbonButton label="꺾은 연결선" icon={ElbowIcon} active={activeTool === 'CONNECT_ELBOW'} onClick={() => onToolChange('CONNECT_ELBOW')}/></RibbonGroup>
    <RibbonGroup label="STYLE" layout="grid">
      {(['SOLID', 'DASHED', 'DOTTED'] as const).map((style) => <button key={style} type="button" className="line-button" data-active={lineStyle === style} title={style === 'SOLID' ? '실선' : style === 'DASHED' ? '대시' : '점선'} aria-label={style} onClick={() => onLineStyleChange(style)}><span data-style={style}/></button>)}
      {([['ARROW', '작은 화살표', ArrowMarkerIcon], ['TRIANGLE_FILLED', '채운 세모', FilledTriangleMarkerIcon], ['TRIANGLE_EMPTY', '빈 세모', EmptyTriangleMarkerIcon], ['CIRCLE', '동그라미', CircleMarkerIcon]] as const).map(([shape, label, MarkerIcon]) => <button key={shape} type="button" className="marker-button" data-active={marker === shape} title={label} aria-label={label} onClick={() => onMarkerChange(shape)}><MarkerIcon size={17}/></button>)}
    </RibbonGroup>
    <RibbonGroup label="COLOR" layout="stack"><label className="color-button" title="배경색"><Palette size={14}/><input type="color" defaultValue="#FFFFFF" onChange={(event) => onColorChange('fill', event.currentTarget.value)}/></label><label className="color-button" title="테두리색"><Square size={14}/><input type="color" defaultValue="#64748B" onChange={(event) => onColorChange('stroke', event.currentTarget.value)}/></label><label className="color-button" title="글자색">T<input type="color" defaultValue="#1F2937" onChange={(event) => onColorChange('textColor', event.currentTarget.value)}/></label></RibbonGroup>
    <RibbonGroup label="ALIGN" layout="grid"><RibbonButton label="좌측 정렬" icon={AlignStartVertical} onClick={() => onAction('ALIGN_LEFT')}/><RibbonButton label="가로 중앙 정렬" icon={AlignCenterVertical} onClick={() => onAction('ALIGN_CENTER')}/><RibbonButton label="우측 정렬" icon={AlignEndVertical} onClick={() => onAction('ALIGN_RIGHT')}/><RibbonButton label="상단 정렬" icon={AlignStartHorizontal} onClick={() => onAction('ALIGN_TOP')}/><RibbonButton label="세로 가운데 정렬" icon={AlignCenterHorizontal} onClick={() => onAction('ALIGN_MIDDLE')}/><RibbonButton label="하단 정렬" icon={AlignEndHorizontal} onClick={() => onAction('ALIGN_BOTTOM')}/></RibbonGroup>
    <RibbonGroup label="VIEW" layout="grid"><select className="paper-select" value={paperSize} title="용지 크기" aria-label="용지 크기" onChange={(event) => onPaperChange(event.currentTarget.value as PaperSize, paperOrientation)}><option value="A4">A4</option><option value="A3">A3</option><option value="A2">A2</option></select><button type="button" className="ribbon-button" title="용지 방향 전환" aria-label="용지 방향 전환" onClick={() => onPaperChange(paperSize, paperOrientation === 'LANDSCAPE' ? 'PORTRAIT' : 'LANDSCAPE')}><RotateCw size={16}/></button><button type="button" className="ribbon-button" title="축소" aria-label="축소" onClick={() => onZoomChange(zoom - .1)}><Minus size={16}/></button><button type="button" className="zoom-button" title="100%로 복원" onClick={() => onZoomChange(1)}>{Math.round(zoom * 100)}%</button><button type="button" className="ribbon-button" title="확대" aria-label="확대" onClick={() => onZoomChange(zoom + .1)}><Plus size={16}/></button><button type="button" className="ribbon-button" data-active={showRulers} title="눈금자 표시/숨김" aria-label="눈금자 표시/숨김" onClick={onToggleRulers}><Ruler size={16}/></button></RibbonGroup>
    <RibbonGroup label="DATA" layout="grid"><RibbonButton label="프로세스 목록" icon={List} onClick={() => onAction('OBJECT_LIST')}/><RibbonButton label="SVG 다운로드" icon={ArrowDownToLine} onClick={() => onAction('SVG')}/><RibbonButton label="이미지 다운로드" icon={ImageDown} onClick={() => onAction('PNG')}/><RibbonButton label="JSON 업로드" icon={ArrowUpFromLine} onClick={() => onAction('UPLOAD')}/></RibbonGroup>
    <div className="auth-actions"><button type="button" title="로그인" onClick={() => onAction('LOGIN')}><LogIn size={15}/><span>Log In</span></button><button type="button" className="signup" title="회원가입" onClick={() => onAction('SIGNUP')}><UserPlus size={15}/><span>Sign Up</span></button></div>
  </header>;
}
