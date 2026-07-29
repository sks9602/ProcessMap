
import React, { useRef } from 'react';
import { 
  Square, 
  GitFork, 
  HelpCircle, 
  Plus, 
  Users, 
  PlayCircle, 
  StopCircle, 
  Download, 
  Upload, 
  FilePlus,
  AlignStartVertical,
  AlignEndVertical,
  AlignCenterVertical,
  AlignStartHorizontal,
  AlignEndHorizontal,
  AlignCenterHorizontal,
  Type,
  Image,
  FileCode2,
  CreditCard,
  Save,
  FolderPlus,
  FilePenLine,
  FolderOpen,
  LogOut,
  LogIn,
  UserPlus,
  UserCog,
  Edit2,
  List
} from 'lucide-react';
import { ToolMode, LineStyle, ArrowShape, ProjectInfo, User } from '../types';

interface ToolbarProps {
  user: User | null;
  projectInfo: ProjectInfo | null;
  onSetTool: (mode: ToolMode) => void;
  onAddProcessMap: () => void;
  onManageActors: () => void;
  onManagePhases: () => void;
  currentTool: ToolMode;
  onAlign: (alignment: string) => void;
  onOpenColorPicker: (type: 'fill' | 'stroke' | 'text') => void;
  onLineStyleChange: (style: LineStyle) => void;
  onLineWidthChange: (width: number) => void;
  onArrowShapeChange: (shape: ArrowShape) => void;
  
  // New props for active link styles
  activeLineStyle: LineStyle;
  activeLineWidth: number;
  activeArrowShape: ArrowShape;
  activeFillColor: string;
  activeStrokeColor: string;
  activeTextColor: string;

  onExport: () => void;
  onImport: (file: File) => void;
  onDownloadImage: () => void;
  onDownloadSvg: () => void;
  onSaveData: () => void;
  onNewProject: () => void;
  onEditProject: () => void;
  onLoadProject: () => void;
  onManageParticipants: () => void;
  onLoginClick: () => void;
  onSignupClick: () => void;
  onLogout: () => void;
  onEditUser: () => void;
  
  // New: Object List Prop
  isObjectListMode?: boolean;
  onToggleObjectList?: () => void;
  editingDisabled?: boolean;
}

/** Separates compact toolbar groups without consuming excess horizontal space. */
const Divider = () => (
    <div className="h-8 w-px bg-gray-200 mx-0.5 self-center"></div>
);

/** Groups related toolbar actions with a shared caption. */
const ButtonGroup = ({ children, label, disabled = false }: { children?: React.ReactNode, label: string, disabled?: boolean }) => (
  <fieldset disabled={disabled} aria-disabled={disabled} className={`flex flex-col h-full px-1 py-0.5 justify-between items-center ${disabled ? 'opacity-40' : ''}`}>
    <div className="flex-1 flex items-center justify-center space-x-0.5">
      {children}
    </div>
    <span className="h-2 text-[8px] text-center text-gray-500 font-semibold uppercase tracking-wider leading-none">{label}</span>
  </fieldset>
);

/** Renders one compact icon action with tooltip and active-state feedback. */
const ToolBtn = ({ 
  onClick, 
  icon: Icon, 
  active = false, 
  title,
  label,
  compact = false,
  disabled = false,
}: { 
  onClick: () => void; 
  icon: React.ElementType; 
  active?: boolean; 
  title: string;
  label?: string; 
  compact?: boolean;
  disabled?: boolean;
}) => (
  <button
    onClick={onClick}
    disabled={disabled}
    title={title}
    className={`p-0.5 rounded flex flex-col items-center justify-center hover:bg-gray-100 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:shadow-none transition-all ${compact ? 'h-4' : 'h-[18px]'} w-6 ${
      active ? 'bg-blue-100 text-blue-700 shadow-inner' : 'text-gray-600 hover:text-gray-900'
    }`}
  >
    <Icon size={13} strokeWidth={2} />
    {label && <span className="text-[9px] font-bold mt-0.5">{label}</span>}
  </button>
);

/** Draws the elbow-connector toolbar glyph. */
const ElbowIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 4v8h16v8" />
    </svg>
);

/** Draws the straight-connector toolbar glyph. */
const StraightIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="4" y1="20" x2="20" y2="4" />
    </svg>
);

/** Draws the solid-line toolbar glyph. */
const SolidLineIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <line x1="2" y1="12" x2="22" y2="12" />
    </svg>
);

/** Draws the dashed-line toolbar glyph. */
const DashedLineIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M2 12h4 M10 12h4 M18 12h4" />
    </svg>
);

/** Draws the dotted-line toolbar glyph. */
const DottedLineIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M2 12h2 M7 12h2 M12 12h2 M17 12h2 M22 12h2" />
    </svg>
);

/** Draws the small-arrow endpoint glyph. */
const ArrowEndIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M5 12h14m-4 4l4-4-4-4" />
    </svg>
);

/** Draws the filled-triangle endpoint glyph. */
const TriangleFilledIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none">
        <path d="M20 12l-8-6v12l8-6z" />
        <line x1="4" y1="12" x2="12" y2="12" stroke="currentColor" strokeWidth="2" />
    </svg>
);

/** Draws the outlined-triangle endpoint glyph. */
const TriangleEmptyIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M20 12l-8-6v12l8-6z" />
        <line x1="4" y1="12" x2="12" y2="12" />
    </svg>
);

/** Draws the circle endpoint glyph. */
const CircleIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none">
        <circle cx="18" cy="12" r="4" />
        <line x1="4" y1="12" x2="14" y2="12" stroke="currentColor" strokeWidth="2" />
    </svg>
);

/** Draws the process-phase toolbar glyph. */
const PhaseIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M2 4 L18 4 L22 12 L18 20 L2 20 Z" />
    </svg>
);

/** Draws the grouped-process toolbar glyph. */
const GroupProcessIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <rect x="9" y="10" width="6" height="6" />
        <path d="M12 11v4M10 13h4" />
    </svg>
);

/** Draws the business-area toolbar glyph. */
const GroupDivisionIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="3" width="20" height="18" rx="2" strokeDasharray="4 2" />
        <rect x="6" y="7" width="4" height="4" />
        <rect x="14" y="14" width="4" height="4" />
    </svg>
);

/** Draws the output-object toolbar glyph. */
const TextOutputIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M4 4h16v14c0 1.5-2 3-4 3s-3-1.5-4-3-3 1.5-4 3-2-3-4-3V4z" />
    </svg>
);

/** Draws the unit-process toolbar glyph. */
const UnitProcessIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);

/** Renders the primary Process Map command toolbar. */
export const Toolbar: React.FC<ToolbarProps> = ({
  user,
  projectInfo,
  onSetTool,
  onAddProcessMap,
  onManageActors,
  onManagePhases,
  currentTool,
  onAlign,
  onOpenColorPicker,
  onLineStyleChange,
  onLineWidthChange,
  onArrowShapeChange,
  activeLineStyle,
  activeLineWidth,
  activeArrowShape,
  activeFillColor,
  activeStrokeColor,
  activeTextColor,
  onExport,
  onImport,
  onDownloadImage,
  onDownloadSvg,
  onSaveData,
  onNewProject,
  onEditProject,
  onLoadProject,
  onManageParticipants,
  onLoginClick,
  onSignupClick,
  onLogout,
  onEditUser,
  isObjectListMode,
  onToggleObjectList,
  editingDisabled = false
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  /** Imports the selected JSON file and resets the native file input. */
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImport(file);
    }
    if (e.target) e.target.value = '';
  };

  return (
    <div data-testid="main-toolbar" className="h-[50px] bg-white border-b border-gray-200 flex items-center px-2 shadow-sm shrink-0 overflow-x-auto select-none">
      
      {/* 1. Project Info Header */}
      <div data-testid="project-info" className="flex w-64 min-w-[256px] flex-col justify-center mr-2 pr-2 py-1">
        <div className="flex items-center text-gray-900 font-extrabold text-sm mb-1">
           <div className="bg-blue-600 p-1 rounded text-white mr-2 shadow-sm">
             <CreditCard size={14} />
           </div>
           {projectInfo ? projectInfo.name : "프로젝트 미선택"}
        </div>
        {projectInfo && (
            <div className="text-[9px] leading-none text-gray-500 font-medium ml-8 bg-gray-100 px-2 py-0.5 rounded-full inline-block text-center">
                {projectInfo.startDate} ~ {projectInfo.endDate}
            </div>
        )}
      </div>

      <Divider />

      <ButtonGroup label="Project">
          <ToolBtn onClick={onNewProject} icon={FolderPlus} title="New Project" />
          <ToolBtn onClick={onEditProject} icon={FilePenLine} title="Edit Project Info" />
          <ToolBtn onClick={onLoadProject} icon={FolderOpen} title="Load Project" />
          <ToolBtn onClick={onManageParticipants} icon={UserCog} title="Manage Participants" />
      </ButtonGroup>

      <Divider />

      <ButtonGroup label="Process">
        <ToolBtn onClick={onAddProcessMap} icon={FilePlus} title="New Map" />
        <ToolBtn disabled={editingDisabled} onClick={onManageActors} icon={Users} title="Manage Actors" />
        <ToolBtn disabled={editingDisabled} onClick={onManagePhases} icon={PhaseIcon} title="Manage Phases" />
      </ButtonGroup>
      
      <Divider />
      
      <ButtonGroup label="Object" disabled={editingDisabled}>
        <div className="grid grid-cols-5 gap-0.5">
            <ToolBtn onClick={() => onSetTool('CREATE_UNIT_PROCESS')} icon={UnitProcessIcon} active={currentTool === 'CREATE_UNIT_PROCESS'} title="Unit Process (ID)" />
            <ToolBtn onClick={() => onSetTool('CREATE_UNIT_PROCESS_NO_ID')} icon={Square} active={currentTool === 'CREATE_UNIT_PROCESS_NO_ID'} title="Unit Process (No ID)" />
            <ToolBtn onClick={() => onSetTool('CREATE_GROUP_PROCESS')} icon={GroupProcessIcon} active={currentTool === 'CREATE_GROUP_PROCESS'} title="Group Process" />
            <ToolBtn onClick={() => onSetTool('CREATE_GROUP_DIVISION')} icon={GroupDivisionIcon} active={currentTool === 'CREATE_GROUP_DIVISION'} title="Division" />
            <ToolBtn onClick={() => onSetTool('CREATE_DECISION')} icon={GitFork} active={currentTool === 'CREATE_DECISION'} title="Decision" />
            
            <ToolBtn onClick={() => onSetTool('CREATE_TEXT_INPUT')} icon={Type} active={currentTool === 'CREATE_TEXT_INPUT'} title="Text Input" />
            <ToolBtn onClick={() => onSetTool('CREATE_TEXT_OUTPUT')} icon={TextOutputIcon} active={currentTool === 'CREATE_TEXT_OUTPUT'} title="Text Output" />
            <ToolBtn onClick={() => onSetTool('CREATE_START')} icon={PlayCircle} active={currentTool === 'CREATE_START'} title="Start" />
            <ToolBtn onClick={() => onSetTool('CREATE_END')} icon={StopCircle} active={currentTool === 'CREATE_END'} title="End" />
            <ToolBtn onClick={() => onSetTool('CREATE_HELP')} icon={HelpCircle} active={currentTool === 'CREATE_HELP'} title="Help" />
        </div>
      </ButtonGroup>

      <Divider />

      <ButtonGroup label="Line" disabled={editingDisabled}>
        <ToolBtn onClick={() => onSetTool('CONNECT_STRAIGHT')} icon={StraightIcon} active={currentTool === 'CONNECT_STRAIGHT'} title="Straight Line" />
        <ToolBtn onClick={() => onSetTool('CONNECT_ELBOW')} icon={ElbowIcon} active={currentTool === 'CONNECT_ELBOW'} title="Elbow Connector" />
      </ButtonGroup>

      <Divider />

      <ButtonGroup label="Style" disabled={editingDisabled}>
        <div className="flex flex-col justify-center space-y-0.5">
            <div className="flex space-x-0.5">
                <ToolBtn compact onClick={() => onLineStyleChange(LineStyle.SOLID)} icon={SolidLineIcon} title="Solid Line" active={activeLineStyle === LineStyle.SOLID} />
                <ToolBtn compact onClick={() => onLineStyleChange(LineStyle.DASHED)} icon={DashedLineIcon} title="Dashed Line" active={activeLineStyle === LineStyle.DASHED} />
                <ToolBtn compact onClick={() => onLineStyleChange(LineStyle.DOTTED)} icon={DottedLineIcon} title="Dotted Line" active={activeLineStyle === LineStyle.DOTTED} />
                <select
                    aria-label="Line width"
                    title="Border/Line Width"
                    value={activeLineWidth}
                    onChange={(event) => onLineWidthChange(Number(event.target.value))}
                    className="h-4 w-[46px] self-center rounded border border-gray-300 bg-white px-1 text-[8px] font-semibold text-gray-600 outline-none hover:border-gray-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                    {[1, 2, 3, 4, 5].map(width => <option key={width} value={width}>{width}px</option>)}
                </select>
            </div>
            <div className="flex space-x-0.5 border-t pt-0.5">
                <ToolBtn compact onClick={() => onArrowShapeChange(ArrowShape.ARROW)} icon={ArrowEndIcon} title="Arrow" active={activeArrowShape === ArrowShape.ARROW} />
                <ToolBtn compact onClick={() => onArrowShapeChange(ArrowShape.TRIANGLE_FILLED)} icon={TriangleFilledIcon} title="Filled Triangle" active={activeArrowShape === ArrowShape.TRIANGLE_FILLED} />
                <ToolBtn compact onClick={() => onArrowShapeChange(ArrowShape.TRIANGLE_EMPTY)} icon={TriangleEmptyIcon} title="Empty Triangle" active={activeArrowShape === ArrowShape.TRIANGLE_EMPTY} />
                <ToolBtn compact onClick={() => onArrowShapeChange(ArrowShape.CIRCLE)} icon={CircleIcon} title="Circle" active={activeArrowShape === ArrowShape.CIRCLE} />
            </div>
        </div>
        <div className="flex flex-col ml-1 border-l pl-1 h-full justify-center space-y-0">
             <button type="button" className="flex items-center space-x-1 cursor-pointer hover:bg-gray-100 rounded transition-colors" title={`Fill Color: ${activeFillColor}`} aria-label={`Fill Color: ${activeFillColor}`} onClick={() => onOpenColorPicker('fill')}>
                 <span className="w-2.5 h-2.5 rounded-sm border border-gray-300" style={{ backgroundColor: activeFillColor }}></span>
                 <span data-testid="active-fill-color" className="w-3 h-3 rounded-sm border border-gray-300 shadow-sm" style={{ backgroundColor: activeFillColor }} />
             </button>
             <button type="button" className="flex items-center space-x-1 cursor-pointer hover:bg-gray-100 rounded transition-colors" title={`Border/Line Color: ${activeStrokeColor}`} aria-label={`Border/Line Color: ${activeStrokeColor}`} onClick={() => onOpenColorPicker('stroke')}>
                 <span className="w-2.5 h-2.5 border-2 rounded-sm" style={{ borderColor: activeStrokeColor }}></span>
                 <span data-testid="active-stroke-color" className="w-3 h-3 rounded-sm border border-gray-300 shadow-sm" style={{ backgroundColor: activeStrokeColor }} />
             </button>
             <button type="button" className="flex items-center space-x-1 cursor-pointer hover:bg-gray-100 rounded transition-colors" title={`Text Color: ${activeTextColor}`} aria-label={`Text Color: ${activeTextColor}`} onClick={() => onOpenColorPicker('text')}>
                 <span className="w-2.5 h-2.5 flex items-center justify-center font-bold text-[8px]" style={{ color: activeTextColor }}>T</span>
                 <span data-testid="active-text-color" className="w-3 h-3 rounded-sm border border-gray-300 shadow-sm" style={{ backgroundColor: activeTextColor }} />
             </button>
        </div>
      </ButtonGroup>
      
      <Divider />
      
      <ButtonGroup label="Align" disabled={editingDisabled}>
        <div className="grid grid-cols-3 gap-0.5">
            <ToolBtn onClick={() => onAlign('left')} icon={AlignStartVertical} title="Align Left" />
            <ToolBtn onClick={() => onAlign('h-center')} icon={AlignCenterVertical} title="Align Center (H)" />
            <ToolBtn onClick={() => onAlign('right')} icon={AlignEndVertical} title="Align Right" />
            <ToolBtn onClick={() => onAlign('top')} icon={AlignStartHorizontal} title="Align Top" />
            <ToolBtn onClick={() => onAlign('v-center')} icon={AlignCenterHorizontal} title="Align Center (V)" />
            <ToolBtn onClick={() => onAlign('bottom')} icon={AlignEndHorizontal} title="Align Bottom" />
        </div>
      </ButtonGroup>

      <Divider />

      {/* NEW: Object List Toggle */}
      <ButtonGroup label="List">
          <ToolBtn onClick={onToggleObjectList || (() => {})} icon={List} active={isObjectListMode} title="Toggle Process Object List" />
      </ButtonGroup>

      <Divider />

      <ButtonGroup label="Data">
        <div className="grid grid-cols-2 gap-0.5">
            <ToolBtn onClick={() => fileInputRef.current?.click()} icon={Upload} title="Import JSON" />
            <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                accept=".json"
            />
            <ToolBtn onClick={onExport} icon={Download} title="Export JSON" />
            <ToolBtn onClick={onDownloadImage} icon={Image} title="Download Image" />
            <ToolBtn onClick={onDownloadSvg} icon={FileCode2} title="Download SVG" />
        </div>
      </ButtonGroup>

      <Divider />

      <ButtonGroup label="Save">
          <ToolBtn onClick={onSaveData} icon={Save} title="Save to Server (Ctrl+S)" />
      </ButtonGroup>
      
      <div className="flex-1"></div>

      <div className="flex items-center pl-4 ml-2 h-full">
          {user ? (
            <div className="flex items-center space-x-3 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-100 shadow-sm">
                <div className="flex flex-col items-end">
                    <span className="text-xs font-bold text-gray-800">{user.name}</span>
                    <span className="text-[10px] text-gray-500">{user.email}</span>
                </div>
                {/* Edit User Info */}
                <button
                    onClick={onEditUser}
                    className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-colors"
                    title="Edit User Info"
                >
                    <Edit2 size={14} />
                </button>
                <div className="h-8 w-px bg-gray-200 mx-1"></div>
                <button 
                    onClick={onLogout}
                    className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors flex flex-col items-center"
                    title="Logout"
                >
                    <LogOut size={18} />
                </button>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
                <button 
                    onClick={onLoginClick}
                    className="flex items-center px-3 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-300 rounded hover:bg-gray-50 hover:text-blue-600 transition-colors shadow-sm"
                >
                    <LogIn size={16} className="mr-1.5" />
                    Log In
                </button>
                <button 
                    onClick={onSignupClick}
                    className="flex items-center px-3 py-2 text-sm font-bold text-white bg-blue-600 rounded hover:bg-blue-700 shadow-sm transition-colors"
                >
                    <UserPlus size={16} className="mr-1.5" />
                    Sign Up
                </button>
            </div>
          )}
      </div>
    </div>
  );
};
