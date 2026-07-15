
import React, { useState, useEffect, useMemo } from 'react';
import { 
  NodeData, LinkData, DiagramData, NodeType, ToolMode, 
  LinkType, ContextMenuState, LineStyle, ArrowShape, Role, Phase, ProjectInfo, User, OAuthProvider
} from './types';
import { COLORS, DEFAULT_NEW_LINK, MOCK_INITIAL_DATA, DEFAULT_NODE_SIZE, DEFAULT_PHASE_HEIGHT } from './constants';
import { Toolbar } from './components/Toolbar';
import { SidebarLeft } from './components/SidebarLeft';
import { SidebarRight } from './components/SidebarRight';
import { Canvas } from './components/Canvas';
import { ContextMenu } from './components/ContextMenu';
import { ProjectFormModal, ProjectListModal } from './components/ProjectModals';
import { AuthModal } from './components/AuthModal';
import { UserEditModal, ColorPickerModal } from './components/Modals';
import { X, ChevronDown, ChevronRight, Plus, Trash, GripVertical, CornerDownRight, Edit2, CheckSquare, Square as SquareIcon, Check, Users, Download, Palette } from 'lucide-react';
import { getAbsoluteAnchor, getLinkPathInfo, generatePathWithJumps } from './utils/geometry';
import { DEFAULT_PAPER_SIZE, getPaperDimensions } from './paperSizes';
import { authApi, projectApi, dataApi } from './api';
import { fitBoundedSegments, getLeafRolesInDisplayOrder, getRoleHeaderWidth, resizeBoundedSegments } from './utils/layoutResize';

const generateId = (prefix: string) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
const PHASE_HEADER_SEGMENT_ID = '__PHASE_HEADER__';

/** Detects an active IME composition so Enter does not prematurely submit Korean text. */
const isImeComposing = (event: React.KeyboardEvent<HTMLInputElement>): boolean => {
  return event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
};

interface MasterRoleDef {
    name: string;
    parentName: string | null;
    color?: string;
    textColor?: string;
    originalName?: string;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authModal, setAuthModal] = useState<{ isOpen: boolean, mode: 'LOGIN' | 'SIGNUP' }>({ isOpen: true, mode: 'LOGIN' });

  const [diagrams, setDiagrams] = useState<DiagramData[]>([MOCK_INITIAL_DATA]);
  const [activeDiagramId, setActiveDiagramId] = useState<string>(MOCK_INITIAL_DATA.ID);
  
  const [projectInfo, setProjectInfo] = useState<ProjectInfo | null>(null);
  const [isProjectFormOpen, setIsProjectFormOpen] = useState(false);
  const [isProjectListOpen, setIsProjectListOpen] = useState(false);
  const [projectList, setProjectList] = useState<ProjectInfo[]>([]);
  const [isProjectListLoading, setIsProjectListLoading] = useState(false);
  const [loadingProjectId, setLoadingProjectId] = useState<string | null>(null);
  const [projectListError, setProjectListError] = useState<string | null>(null);
  
  const activeDiagramIndex = diagrams.findIndex(d => d.ID === activeDiagramId);
  const activeDiagram = activeDiagramIndex >= 0 ? diagrams[activeDiagramIndex] : (diagrams.length > 0 ? diagrams[0] : null);

  const [currentViewId, setCurrentViewId] = useState<string | null>(null);
  const [viewStack, setViewStack] = useState<{id: string, name: string}[]>([]);
  
  const [toolMode, setToolMode] = useState<ToolMode>('SELECT');
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const [selectedLinkIds, setSelectedLinkIds] = useState<Set<string>>(new Set());
  const [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);

  const [defaultLineStyle, setDefaultLineStyle] = useState<LineStyle>(LineStyle.SOLID);
  const [defaultLineWidth, setDefaultLineWidth] = useState(1);
  const [defaultArrowShape, setDefaultArrowShape] = useState<ArrowShape>(ArrowShape.ARROW);
  const [defaultFillColor, setDefaultFillColor] = useState<string | null>(null);
  const [defaultStrokeColor, setDefaultStrokeColor] = useState<string | null>(null);
  const [defaultTextColor, setDefaultTextColor] = useState<string | null>(null);
  
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isObjectListMode, setIsObjectListMode] = useState(false);

  const [contextMenu, setContextMenu] = useState<ContextMenuState>({ visible: false, x: 0, y: 0 });
  
  const [isMapActorModalOpen, setIsMapActorModalOpen] = useState(false); 
  const [isActorManagerOpen, setIsActorManagerOpen] = useState(false);
  const [isPhaseManagerOpen, setIsPhaseManagerOpen] = useState(false);
  const [userEditModalOpen, setUserEditModalOpen] = useState(false);
  const [colorPickerState, setColorPickerState] = useState<{
      isOpen: boolean;
      initialColor: string;
      title: string;
      onApply: (color: string) => void;
  }>({ isOpen: false, initialColor: '#000000', title: 'Pick Color', onApply: () => {} });
  
  const [masterRoles, setMasterRoles] = useState<Record<string, MasterRoleDef>>({});
  
  const [tempSelectedRoleNames, setTempSelectedRoleNames] = useState<Set<string>>(new Set());
  const [editingRoleName, setEditingRoleName] = useState<string | null>(null);
  const [editInputValue, setEditInputValue] = useState('');
  const [addingChildTo, setAddingChildTo] = useState<string | null>(null);
  const [addChildInputValue, setAddChildInputValue] = useState('');
  const [newRootActorName, setNewRootActorName] = useState('');
  const [newMapSelectedRoles, setNewMapSelectedRoles] = useState<Set<string>>(new Set());
  const [draggedMasterRoleName, setDraggedMasterRoleName] = useState<string | null>(null);

  const [newPhaseName, setNewPhaseName] = useState('');
  const [editingPhaseId, setEditingPhaseId] = useState<string | null>(null);
  const [editingPhaseName, setEditingPhaseName] = useState('');
  const [draggedPhaseId, setDraggedPhaseId] = useState<string | null>(null);

  const allProjectNodes = useMemo(() => {
      const targetTypes = [NodeType.UNIT_PROCESS, NodeType.GROUP_PROCESS, NodeType.GROUP_DIVISION];
      return diagrams.flatMap(d => d.NODES).filter(n => targetTypes.includes(n.TYPE));
  }, [diagrams]);

  const visiblePhases = useMemo(() => {
      if (!activeDiagram?.PHASES) return [];
      return activeDiagram.PHASES
          .filter(p => (p.PARENT_ID || null) === (currentViewId || null))
          .sort((a, b) => a.ORDER - b.ORDER);
  }, [activeDiagram, currentViewId]);

  // --- API Integration Handlers ---

  const handleLogin = async (email: string, password: string) => {
      try {
          const userData = await authApi.login(email, password);
          setUser(userData);
      } catch (error) {
          console.error("Login failed", error);
          throw error; 
      }
  };

  const handleSignup = async (email: string, password: string, name: string) => {
      try {
          const userData = await authApi.signup(email, password, name);
          setUser(userData);
      } catch (error) {
          console.error("Signup failed", error);
          throw error;
      }
  };

  /** Authenticates through a selected mock OAuth provider. */
  const handleOAuthLogin = async (provider: OAuthProvider) => {
      try {
          const userData = await authApi.oauthLogin(provider);
          setUser(userData);
      } catch (error) {
          console.error('OAuth login failed', error);
          throw error;
      }
  };

  const handleLogout = () => {
      setUser(null);
      setProjectInfo(null);
      setDiagrams([MOCK_INITIAL_DATA]);
      setActiveDiagramId(MOCK_INITIAL_DATA.ID);
      setAuthModal({ isOpen: true, mode: 'LOGIN' });
  };

  const handleEditUser = () => {
      if (!user) return;
      setUserEditModalOpen(true);
  };
  
  const handleSaveUserInfo = async (newName: string, newPassword?: string) => {
      if(user) {
          try {
              const updatedUser = { ...user, name: newName };
              if (newPassword) updatedUser.password = newPassword;
              const savedUser = await authApi.updateUser(updatedUser);
              setUser(savedUser);
              alert('User information updated successfully.');
          } catch (error) {
              console.error("Failed to update user", error);
              alert('Failed to update user information.');
          }
      }
  };

  const handleSaveData = async () => {
    if (!projectInfo) {
      alert("Please create or load a project first.");
      return;
    }

    try {
      const payload = {
        project: projectInfo,
        diagrams: diagrams,
        updatedBy: user?.email,
        updatedAt: new Date().toISOString()
      };

      await dataApi.save(payload);
      alert('Successfully saved to server.');
    } catch (error) {
      console.error('Save error:', error);
      alert('Failed to save data to server.');
    }
  };

  const handleCreateProject = async (data: ProjectInfo) => {
    try {
        const newProject = await projectApi.create({ ...data, id: generateId('proj') });
        setProjectInfo(newProject);
        setDiagrams([MOCK_INITIAL_DATA]); 
        setActiveDiagramId(MOCK_INITIAL_DATA.ID);
        setIsProjectFormOpen(false);
    } catch (error) {
        console.error("Failed to create project", error);
        alert('Failed to create project.');
    }
  };

  const handleUpdateProject = async (data: ProjectInfo) => {
    if (!projectInfo) return;
    try {
        const updated = await projectApi.update({ ...projectInfo, ...data });
        setProjectInfo(updated);
        setIsProjectFormOpen(false);
    } catch (error) {
        console.error("Failed to update project", error);
        alert('Failed to update project.');
    }
  };

  /** Opens the project selector and loads registered project metadata. */
  const handleLoadProjectList = async () => {
     setIsProjectListOpen(true);
     setIsProjectListLoading(true);
     setProjectListError(null);
     try {
         const list = await projectApi.getList();
         setProjectList(list);
     } catch (error) {
         console.error("Failed to load project list", error);
         setProjectListError('프로젝트 목록을 불러오지 못했습니다. 다시 시도해 주세요.');
     } finally {
         setIsProjectListLoading(false);
     }
  };

  /** Loads the selected project's metadata and replaces the complete Process Map workspace. */
  const handleLoadProjectDetail = async (project: ProjectInfo) => {
      if (!project.id) return;
      setLoadingProjectId(project.id);
      setProjectListError(null);
      try {
          const loadedData = await dataApi.load(project.id);
          const loadedDiagrams = loadedData?.diagrams?.length
              ? loadedData.diagrams
              : [{ ...MOCK_INITIAL_DATA, ID: `${project.id}-main`, NAME: `${project.name} Process Map` }];

          setProjectInfo(loadedData?.project ?? project);
          setDiagrams(loadedDiagrams);
          setActiveDiagramId(loadedDiagrams[0].ID);
          setCurrentViewId(null);
          setViewStack([]);
          setSelectedNodeIds(new Set());
          setSelectedLinkIds(new Set());
          setSelectedPhaseId(null);
          setSelectedRoleId(null);
          setMasterRoles({});
          setIsObjectListMode(false);
          setIsProjectListOpen(false);
      } catch (error) {
          console.error("Failed to load project data", error);
          setProjectListError('선택한 프로젝트의 Process Map을 불러오지 못했습니다.');
      } finally {
          setLoadingProjectId(null);
      }
  };

  // --- End API Integration Handlers ---

  const openColorPicker = (title: string, initialColor: string, onApply: (c: string) => void) => {
      setColorPickerState({ isOpen: true, title, initialColor, onApply });
  };

  /** Applies a toolbar color to the selection and retains it for subsequently created items. */
  const handleToolbarColorAction = (type: 'fill' | 'stroke' | 'text') => {
      let initialColor = type === 'fill'
          ? (defaultFillColor ?? '#ffffff')
          : type === 'stroke'
              ? (defaultStrokeColor ?? COLORS.nodeBorder)
              : (defaultTextColor ?? '#1f2937');
      if (selectedNodeIds.size > 0) {
          const node = activeDiagram.NODES.find(n => n.ID === Array.from(selectedNodeIds)[0]);
          if (node) {
              if (type === 'fill') initialColor = node.BACKGROUND_COLOR || initialColor;
              if (type === 'stroke') initialColor = node.BORDER_COLOR || initialColor;
              if (type === 'text') initialColor = node.TEXT_COLOR || initialColor;
          }
      } else if (selectedLinkIds.size > 0 && type === 'stroke') {
           const link = activeDiagram.LINKS.find(l => l.ID === Array.from(selectedLinkIds)[0]);
           if (link) initialColor = link.COLOR || initialColor;
      } else if (selectedRoleId) {
          const role = activeDiagram.ROLES.find(r => r.ID === selectedRoleId);
          if (role) {
               if (type === 'fill') initialColor = role.COLOR || initialColor;
               if (type === 'text') initialColor = role.TEXT_COLOR || initialColor;
          }
      }

      openColorPicker(
          type === 'fill' ? 'Fill Color' : type === 'stroke' ? 'Border/Line Color' : 'Text Color',
          initialColor,
          (color) => {
              if (type === 'fill') setDefaultFillColor(color);
              else if (type === 'stroke') setDefaultStrokeColor(color);
              else setDefaultTextColor(color);

              if (selectedNodeIds.size > 0) {
                  if (type === 'fill') selectedNodeIds.forEach(id => updateNode(id, { BACKGROUND_COLOR: color }));
                  else if (type === 'stroke') selectedNodeIds.forEach(id => updateNode(id, { BORDER_COLOR: color })); 
                  else if (type === 'text') selectedNodeIds.forEach(id => updateNode(id, { TEXT_COLOR: color }));
              } else if (selectedLinkIds.size > 0) {
                  if (type === 'stroke') selectedLinkIds.forEach(id => updateLink(id, { COLOR: color })); 
              } else if (selectedRoleId) {
                  if (type === 'fill') updateRole(selectedRoleId, { COLOR: color });
                  if (type === 'text') updateRole(selectedRoleId, { TEXT_COLOR: color });
              }
          }
      );
  };

  const handleToggleObjectList = () => {
      setIsObjectListMode(!isObjectListMode);
      setIsSidebarOpen(!isObjectListMode); 
      if (!isObjectListMode) {
          setSelectedNodeIds(new Set());
          setSelectedLinkIds(new Set());
          setSelectedPhaseId(null);
          setSelectedRoleId(null);
      }
  };

  /** Adds a dropped object with the current toolbar border defaults. */
  const handleDropNode = (nodeData: NodeData, x: number, y: number) => {
      const newNode: NodeData = {
          ...nodeData,
          ID: generateId('node'),
          X: x - (nodeData.WIDTH / 2),
           Y: y - (nodeData.HEIGHT / 2),
           PARENT_ID: currentViewId,
           BORDER_STYLE: defaultLineStyle,
           BORDER_WIDTH: defaultLineWidth,
           ...(defaultFillColor ? { BACKGROUND_COLOR: defaultFillColor } : {}),
           ...(defaultStrokeColor ? { BORDER_COLOR: defaultStrokeColor } : {}),
           ...(defaultTextColor ? { TEXT_COLOR: defaultTextColor } : {}),
       };
      
      updateDiagram({ NODES: [...activeDiagram.NODES, newNode] });
      setSelectedNodeIds(new Set([newNode.ID]));
      setIsSidebarOpen(true);
      setIsObjectListMode(false); 
  };

  if (!activeDiagram) {
      return (
          <div className="flex h-screen w-screen items-center justify-center bg-gray-100">
              <div className="text-gray-500">Loading Process Map Studio...</div>
          </div>
      );
  }

  const getGlobalRoleHierarchy = () => {
      const globalRoles: Record<string, { 
          name: string, 
          parentName: string | null, 
          color?: string, 
          textColor?: string 
      }> = {};

      diagrams.forEach(d => {
          d.ROLES.forEach(r => {
              if (!globalRoles[r.NAME]) {
                  globalRoles[r.NAME] = { 
                      name: r.NAME, 
                      parentName: null, 
                      color: r.COLOR, 
                      textColor: r.TEXT_COLOR 
                  };
              }
              if (r.PARENT_ID) {
                  const parentRole = d.ROLES.find(p => p.ID === r.PARENT_ID);
                  if (parentRole) {
                      globalRoles[r.NAME].parentName = parentRole.NAME;
                  }
              }
          });
      });
      return globalRoles;
  };

  const buildTreeFromMap = (roleMap: Record<string, MasterRoleDef>) => {
      const tree: { name: string, children: string[] }[] = [];
      const childrenMap = new Map<string, string[]>();

      Object.values(roleMap).forEach((r: MasterRoleDef) => {
          if (!childrenMap.has(r.name)) childrenMap.set(r.name, []);
          
          if (r.parentName) {
              if (!childrenMap.has(r.parentName)) childrenMap.set(r.parentName, []);
              childrenMap.get(r.parentName)!.push(r.name);
          }
      });

      Object.values(roleMap).forEach((r: MasterRoleDef) => {
          if (!r.parentName) {
              tree.push({ name: r.name, children: childrenMap.get(r.name) || [] });
          }
      });
      return { tree, childrenMap };
  };

  const updateDiagram = (updates: Partial<DiagramData>) => {
    const newDiagrams = [...diagrams];
    const idx = diagrams.findIndex(d => d.ID === activeDiagram.ID);
    if (idx >= 0) {
        newDiagrams[idx] = { ...activeDiagram, ...updates };
        setDiagrams(newDiagrams);
    }
  };

  const updateDiagramById = (id: string, updates: Partial<DiagramData>) => {
      setDiagrams(prev => prev.map(d => d.ID === id ? { ...d, ...updates } : d));
  };
  
  const updateLink = (id: string, updates: Partial<LinkData>) => {
    const newLinks = activeDiagram.LINKS.map(l => l.ID === id ? { ...l, ...updates } : l);
    updateDiagram({ LINKS: newLinks });
  };

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

        if (selectedLinkIds.size === 1) {
            const linkId = Array.from(selectedLinkIds)[0];
            const link = activeDiagram.LINKS.find(l => l.ID === linkId);
            
            if (link && link.TYPE === LinkType.STRAIGHT) {
                const source = activeDiagram.NODES.find(n => n.ID === link.SOURCE_ID);
                const target = activeDiagram.NODES.find(n => n.ID === link.TARGET_ID);
                
                if (source && target) {
                    const dx = Math.abs((source.X + source.WIDTH/2) - (target.X + target.WIDTH/2));
                    const dy = Math.abs((source.Y + source.HEIGHT/2) - (target.Y + target.HEIGHT/2));
                    const isHorizontal = dx > dy;
                    const step = 0.05; 
                    const getDefaults = () => {
                         if (isHorizontal) {
                             const srcLeft = source.X < target.X;
                             return { s: { X: srcLeft ? 1 : 0, Y: 0.5 }, t: { X: srcLeft ? 0 : 1, Y: 0.5 } };
                         } else {
                             const srcTop = source.Y < target.Y;
                             return { s: { X: 0.5, Y: srcTop ? 1 : 0 }, t: { X: 0.5, Y: srcTop ? 0 : 1 } };
                         }
                    };
                    const defaults = getDefaults();
                    let sAnchor = link.SOURCE_ANCHOR || defaults.s;
                    let tAnchor = link.TARGET_ANCHOR || defaults.t;
                    let changed = false;

                    if (isHorizontal) {
                         if (e.key === 'ArrowUp') { sAnchor = { ...sAnchor, Y: Math.max(0, sAnchor.Y - step) }; tAnchor = { ...tAnchor, Y: Math.max(0, tAnchor.Y - step) }; changed = true; }
                         else if (e.key === 'ArrowDown') { sAnchor = { ...sAnchor, Y: Math.min(1, sAnchor.Y + step) }; tAnchor = { ...tAnchor, Y: Math.min(1, tAnchor.Y + step) }; changed = true; }
                    } else {
                         if (e.key === 'ArrowLeft') { sAnchor = { ...sAnchor, X: Math.max(0, sAnchor.X - step) }; tAnchor = { ...tAnchor, X: Math.max(0, tAnchor.X - step) }; changed = true; }
                         else if (e.key === 'ArrowRight') { sAnchor = { ...sAnchor, X: Math.min(1, sAnchor.X + step) }; tAnchor = { ...tAnchor, X: Math.min(1, tAnchor.X + step) }; changed = true; }
                    }

                    if (changed) { e.preventDefault(); updateLink(link.ID, { SOURCE_ANCHOR: sAnchor, TARGET_ANCHOR: tAnchor }); return; }
                }
            }
        }

        if (selectedNodeIds.size > 0) {
            let dx = 0; let dy = 0;
            const moveStep = e.shiftKey ? 10 : 2; 
            let moved = false;
            switch(e.key) {
                case 'ArrowUp': dy = -moveStep; moved = true; break;
                case 'ArrowDown': dy = moveStep; moved = true; break;
                case 'ArrowLeft': dx = -moveStep; moved = true; break;
                case 'ArrowRight': dx = moveStep; moved = true; break;
            }
            if (moved) {
                e.preventDefault(); 
                const newNodes = activeDiagram.NODES.map(node => {
                    if (selectedNodeIds.has(node.ID)) return { ...node, X: node.X + dx, Y: node.Y + dy };
                    return node;
                });
                updateDiagram({ NODES: newNodes });
            }
        }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLinkIds, selectedNodeIds, activeDiagram, updateLink]);

  /** Reorders Process Maps while preserving each map's stable identifier and active selection. */
  const reorderDiagrams = (fromIndex: number, toIndex: number) => {
      const newDiagrams = [...diagrams];
      const [moved] = newDiagrams.splice(fromIndex, 1);
      newDiagrams.splice(toIndex, 0, moved);
      setDiagrams(newDiagrams);
  };

  const duplicateDiagram = (diagramId: string) => {
      const sourceDiagram = diagrams.find(d => d.ID === diagramId);
      if (!sourceDiagram) return;

      const newId = generateId('map');
      const idMap = new Map<string, string>();
      
      const newNodes = sourceDiagram.NODES.map(n => { const nid = generateId('node'); idMap.set(n.ID, nid); return { ...n, ID: nid }; });
      newNodes.forEach(n => { if (n.PARENT_ID && idMap.has(n.PARENT_ID)) n.PARENT_ID = idMap.get(n.PARENT_ID)!; });

      const newRoles = sourceDiagram.ROLES.map(r => { const rid = generateId('role'); idMap.set(r.ID, rid); return { ...r, ID: rid }; });
      newRoles.forEach(r => { if (r.PARENT_ID && idMap.has(r.PARENT_ID)) r.PARENT_ID = idMap.get(r.PARENT_ID)!; });
      
      const newPhases = (sourceDiagram.PHASES || []).map(p => { const pid = generateId('phase'); idMap.set(p.ID, pid); return { ...p, ID: pid }; });

      const newLinks = sourceDiagram.LINKS.map(l => {
          const lid = generateId('link');
          return { ...l, ID: lid, SOURCE_ID: idMap.get(l.SOURCE_ID) || l.SOURCE_ID, TARGET_ID: idMap.get(l.TARGET_ID) || l.TARGET_ID, PARENT_ID: (l.PARENT_ID && idMap.has(l.PARENT_ID)) ? idMap.get(l.PARENT_ID)! : l.PARENT_ID };
      });

      const newDiagram: DiagramData = {
          ...sourceDiagram, ID: newId, NAME: `${sourceDiagram.NAME} (Copy)`, NODES: newNodes, LINKS: newLinks, ROLES: newRoles, PHASES: newPhases
      };

      const sourceIndex = diagrams.findIndex(d => d.ID === diagramId);
      const newDiagrams = [...diagrams];
      newDiagrams.splice(sourceIndex + 1, 0, newDiagram);
      setDiagrams(newDiagrams);
      setActiveDiagramId(newId);
  };

  const deleteDiagram = (id: string) => {
      if (diagrams.length <= 1) { alert("Cannot delete the only remaining Process Map."); return; }
      const newDiagrams = diagrams.filter(d => d.ID !== id);
      setDiagrams(newDiagrams);
      if (activeDiagramId === id) { setActiveDiagramId(newDiagrams[0].ID); setCurrentViewId(null); setViewStack([]); }
  };

  const initAddDiagram = () => {
      const globalRaw = getGlobalRoleHierarchy();
      const masterSnapshot: Record<string, MasterRoleDef> = {};
      Object.entries(globalRaw).forEach(([name, def]) => {
          masterSnapshot[name] = { ...def, originalName: name };
      });
      setMasterRoles(masterSnapshot);

      setNewMapSelectedRoles(new Set(activeDiagram.ROLES.map(r => r.NAME)));
      setIsMapActorModalOpen(true);
  };

  const initActorManager = () => {
      const globalRaw = getGlobalRoleHierarchy();
      const masterSnapshot: Record<string, MasterRoleDef> = {};
      Object.entries(globalRaw).forEach(([name, def]) => {
          masterSnapshot[name] = { ...def, originalName: name };
      });
      setMasterRoles(masterSnapshot);
      setTempSelectedRoleNames(new Set(activeDiagram.ROLES.map(r => r.NAME)));
      setEditingRoleName(null);
      setAddingChildTo(null);
      setNewRootActorName('');
      setIsActorManagerOpen(true);
  };

  const createDiagramWithActors = (selectedRoleNames: Set<string>) => {
      const raw = getGlobalRoleHierarchy();
      const rolesToCreate: Role[] = [];
      const nameToRoleMap = new Map<string, Role>();
      
      Array.from(selectedRoleNames).forEach((name, idx) => {
          const globalDef = raw[name];
          const newRole: Role = {
              ID: generateId('role'), NAME: name, HEIGHT: 150, ORDER: idx,
              COLOR: globalDef?.color, TEXT_COLOR: globalDef?.textColor, PARENT_ID: null
          };
          nameToRoleMap.set(name, newRole);
          rolesToCreate.push(newRole);
      });

      rolesToCreate.forEach(role => {
          const globalDef = raw[role.NAME];
          if (globalDef && globalDef.parentName) {
              const parentRole = nameToRoleMap.get(globalDef.parentName);
              if (parentRole) role.PARENT_ID = parentRole.ID;
          }
      });

      const newMap: DiagramData = {
          ID: generateId('map'), NAME: 'New Process Map', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: rolesToCreate, PHASES: [], PAPER_SIZE: DEFAULT_PAPER_SIZE
      };
      
      const newDiagrams = [...diagrams, newMap];
      setDiagrams(newDiagrams);
      setActiveDiagramId(newMap.ID);
      setCurrentViewId(null);
      setViewStack([]);
      setIsMapActorModalOpen(false);
  };

  const handleMasterToggle = (name: string) => {
      const newSet = new Set(tempSelectedRoleNames);
      if (newSet.has(name)) {
          newSet.delete(name);
      } else {
          newSet.add(name);
          let curr: MasterRoleDef | undefined = masterRoles[name];
          while(curr && curr.parentName) {
              const parent: MasterRoleDef | undefined = masterRoles[curr.parentName];
              if (parent) {
                  newSet.add(curr.parentName);
                  curr = parent;
              } else { break; }
          }
      }
      setTempSelectedRoleNames(newSet);
  };

  const handleMasterAddChild = (parentName: string, childName: string) => {
      if (!childName.trim()) return;
      if (masterRoles[childName]) { alert('Actor name already exists'); return; }

      const newRoles = { ...masterRoles };
      newRoles[childName] = { name: childName, parentName: parentName, color: '#f3f4f6', textColor: '#000000', originalName: undefined };
      setMasterRoles(newRoles);
      
      const newSet = new Set(tempSelectedRoleNames);
      newSet.add(childName);
      newSet.add(parentName);
      setTempSelectedRoleNames(newSet);
      setAddingChildTo(null);
      setAddChildInputValue('');
  };

  const handleMasterAddRoot = (name: string) => {
      if (!name.trim()) return;
      if (masterRoles[name]) { alert('Actor name already exists'); return; }

      const newRoles = { ...masterRoles };
      newRoles[name] = { name: name, parentName: null, color: '#f3f4f6', textColor: '#000000', originalName: undefined };
      setMasterRoles(newRoles);
      
      const newSet = new Set(tempSelectedRoleNames);
      newSet.add(name);
      setTempSelectedRoleNames(newSet);
      setNewRootActorName('');
  };

  const handleMasterRename = (oldName: string, newName: string) => {
      if (!newName.trim() || oldName === newName) { setEditingRoleName(null); return; }
      if (masterRoles[newName]) { alert('Actor name already exists'); return; }

      const newRoles = { ...masterRoles };
      const def = newRoles[oldName];
      newRoles[newName] = { ...def, name: newName, originalName: def.originalName };
      Object.values(newRoles).forEach((r: MasterRoleDef) => { if (r.parentName === oldName) r.parentName = newName; });
      delete newRoles[oldName];
      setMasterRoles(newRoles);

      const newSet = new Set(tempSelectedRoleNames);
      if (newSet.has(oldName)) { newSet.delete(oldName); newSet.add(newName); }
      setTempSelectedRoleNames(newSet);
      setEditingRoleName(null);
      setEditInputValue('');
  };

  const handleMasterColorUpdate = (roleName: string, type: 'bg' | 'text', color: string) => {
      const newRoles = { ...masterRoles };
      if (newRoles[roleName]) {
          newRoles[roleName] = { 
              ...newRoles[roleName], 
              color: type === 'bg' ? color : newRoles[roleName].color,
              textColor: type === 'text' ? color : newRoles[roleName].textColor
          };
          setMasterRoles(newRoles);
      }
  };

  /** Applies actor selections, hierarchy, and sibling order to the active Process Map. */
  const handleApplyRoles = () => {
      const renames: {from: string, to: string}[] = [];
      Object.values(masterRoles).forEach((r: MasterRoleDef) => {
          if (r.originalName && r.name !== r.originalName) renames.push({ from: r.originalName, to: r.name });
      });

      let updatedDiagrams = [...diagrams];
      if (renames.length > 0) {
          updatedDiagrams = updatedDiagrams.map(d => {
              const newRoles = d.ROLES.map(r => {
                  const rename = renames.find(rn => rn.from === r.NAME);
                  return rename ? { ...r, NAME: rename.to } : r;
              });
              return { ...d, ROLES: newRoles };
          });
          setDiagrams(updatedDiagrams);
      }

      const currentDiagram = updatedDiagrams.find(d => d.ID === activeDiagramId)!;
      const nextRoles: Role[] = [];
      const nameToRoleMap = new Map<string, Role>();
      const currentRolesByName = new Map(currentDiagram.ROLES.map(role => [role.NAME, role]));
      const orderedSelectedNames = Object.values(masterRoles)
          .map(role => role.name)
          .filter(name => tempSelectedRoleNames.has(name));

      orderedSelectedNames.forEach(name => {
          const currentRole = currentRolesByName.get(name);
          if (currentRole) {
              const copiedRole = { ...currentRole };
              nextRoles.push(copiedRole);
              nameToRoleMap.set(name, copiedRole);
          } else {
              const def = masterRoles[name];
              const newRole: Role = {
                  ID: generateId('role'), NAME: name, HEIGHT: 150, ORDER: nextRoles.length,
                  COLOR: def?.color || '#f3f4f6', TEXT_COLOR: def?.textColor || '#000000', PARENT_ID: null
              };
              nextRoles.push(newRole);
              nameToRoleMap.set(name, newRole);
          }
      });

      const siblingOrder = new Map<string, number>();
      nextRoles.forEach(r => {
          const def = masterRoles[r.NAME];
          if (def && def.parentName) {
              const parent = nameToRoleMap.get(def.parentName);
              r.PARENT_ID = parent ? parent.ID : null;
          } else { r.PARENT_ID = null; }
          const parentKey = def?.parentName || '__ROOT__';
          r.ORDER = siblingOrder.get(parentKey) || 0;
          siblingOrder.set(parentKey, r.ORDER + 1);
      });

      const finalDiagrams = updatedDiagrams.map(d => d.ID === activeDiagramId ? { ...d, ROLES: nextRoles } : d);
      setDiagrams(finalDiagrams);
      setIsActorManagerOpen(false);
  };

  /** Reorders master actors within their current parent while preserving hierarchy. */
  const reorderMasterRoles = (draggedName: string, targetName: string) => {
      if (!draggedName || draggedName === targetName) return;

      setMasterRoles(previousRoles => {
          const draggedRole = previousRoles[draggedName];
          const targetRole = previousRoles[targetName];
          if (!draggedRole || !targetRole || draggedRole.parentName !== targetRole.parentName) return previousRoles;

          const definitions = Object.values(previousRoles);
          const siblingPositions = definitions
              .map((role, index) => ({ role, index }))
              .filter(({ role }) => role.parentName === draggedRole.parentName)
              .map(({ index }) => index);
          const siblings = siblingPositions.map(index => definitions[index]);
          const fromIndex = siblings.findIndex(role => role.name === draggedName);
          const toIndex = siblings.findIndex(role => role.name === targetName);
          if (fromIndex < 0 || toIndex < 0) return previousRoles;

          const [movedRole] = siblings.splice(fromIndex, 1);
          siblings.splice(toIndex, 0, movedRole);
          const reorderedDefinitions = [...definitions];
          siblingPositions.forEach((position, index) => {
              reorderedDefinitions[position] = siblings[index];
          });

          return Object.fromEntries(reorderedDefinitions.map(role => [role.name, role]));
      });
  };

  /** Renders the recursive master-role tree without remounting active IME input elements. */
  const renderGlobalRoleTree = (tree: { name: string, children: string[] }[], selectionSet: Set<string>, onToggle: (name: string) => void, depth = 0): React.ReactNode => {
       return (
          <>
          {tree.map(node => (
              <React.Fragment key={node.name}>
                  <div
                      role="listitem"
                      aria-label={`Actor ${node.name}`}
                      className={`group flex items-center p-2 bg-gray-50 rounded hover:bg-gray-100 mb-1 transition-opacity ${draggedMasterRoleName === node.name ? 'opacity-50' : ''}`}
                      style={{ marginLeft: `${depth * 20}px` }}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                          event.preventDefault();
                          reorderMasterRoles(event.dataTransfer.getData('text/plain'), node.name);
                          setDraggedMasterRoleName(null);
                      }}
                  >
                      <button
                          type="button"
                          draggable
                          className="mr-1 cursor-grab rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700 active:cursor-grabbing"
                          title={`Reorder actor ${node.name}`}
                          aria-label={`Reorder actor ${node.name}`}
                          onDragStart={(event) => {
                              event.dataTransfer.effectAllowed = 'move';
                              event.dataTransfer.setData('text/plain', node.name);
                              setDraggedMasterRoleName(node.name);
                          }}
                          onDragEnd={() => setDraggedMasterRoleName(null)}
                          onKeyDown={(event) => {
                              if (!event.altKey) return;
                              const currentIndex = tree.findIndex(item => item.name === node.name);
                              const targetIndex = event.key === 'ArrowUp' ? currentIndex - 1 : event.key === 'ArrowDown' ? currentIndex + 1 : -1;
                              if (targetIndex < 0 || targetIndex >= tree.length) return;
                              event.preventDefault();
                              reorderMasterRoles(node.name, tree[targetIndex].name);
                          }}
                      >
                          <GripVertical size={14}/>
                      </button>
                      <input type="checkbox" checked={selectionSet.has(node.name)} onChange={() => onToggle(node.name)} className="rounded text-blue-600 focus:ring-blue-500 mr-2" />
                      <div className="flex-1 flex items-center">
                          {editingRoleName === node.name ? (
                              <div className="flex items-center space-x-1 w-full">
                                   <input autoFocus type="text" className="border rounded px-1 text-sm flex-1" value={editInputValue} onChange={e => setEditInputValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !isImeComposing(e)) handleMasterRename(node.name, editInputValue); if (e.key === 'Escape' && !isImeComposing(e)) setEditingRoleName(null); }} onClick={e => e.stopPropagation()} />
                                  
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); openColorPicker('Actor Fill', masterRoles[node.name]?.color || '#f3f4f6', (c) => handleMasterColorUpdate(node.name, 'bg', c)); }} 
                                    className="w-5 h-5 rounded border shadow-sm" 
                                    style={{ backgroundColor: masterRoles[node.name]?.color || '#f3f4f6' }}
                                    title="Background Color"
                                  />
                                   <button 
                                    onClick={(e) => { e.stopPropagation(); openColorPicker('Actor Text', masterRoles[node.name]?.textColor || '#000000', (c) => handleMasterColorUpdate(node.name, 'text', c)); }} 
                                    className="w-5 h-5 rounded border shadow-sm flex items-center justify-center font-bold text-xs" 
                                    style={{ backgroundColor: '#ffffff', color: masterRoles[node.name]?.textColor || '#000000' }}
                                    title="Text Color"
                                  >T</button>

                                  <button onClick={() => handleMasterRename(node.name, editInputValue)} className="text-green-600 hover:bg-green-100 p-0.5 rounded"><Check size={14}/></button>
                                  <button onClick={() => setEditingRoleName(null)} className="text-red-500 hover:bg-red-100 p-0.5 rounded"><X size={14}/></button>
                              </div>
                          ) : ( 
                            <div className="flex items-center space-x-2 w-full cursor-pointer" onClick={() => onToggle(node.name)}>
                                <span className="text-sm font-medium select-none flex-1">{node.name}</span>
                                <div className="flex space-x-1 opacity-50">
                                    <div className="w-3 h-3 rounded border" style={{ backgroundColor: masterRoles[node.name]?.color || '#f3f4f6' }}></div>
                                    <div className="w-3 h-3 rounded border flex items-center justify-center text-[8px]" style={{ color: masterRoles[node.name]?.textColor || '#000000' }}>T</div>
                                </div>
                            </div>
                          )}
                      </div>
                      {editingRoleName !== node.name && (
                          <div className="hidden group-hover:flex space-x-1 ml-2">
                              <button onClick={(e) => { e.stopPropagation(); setEditingRoleName(node.name); setEditInputValue(node.name); }} className="text-gray-500 hover:text-blue-600 p-1" title="Rename & Style"><Edit2 size={12} /></button>
                              <button onClick={(e) => { e.stopPropagation(); setAddingChildTo(node.name); setAddChildInputValue(''); }} className="text-gray-500 hover:text-green-600 p-1" title="Add Child Actor"><Plus size={14} /></button>
                          </div>
                      )}
                  </div>
                  {addingChildTo === node.name && (
                       <div className="flex items-center p-1 mb-1 space-x-2" style={{ marginLeft: `${(depth + 1) * 20}px` }}>
                            <CornerDownRight size={14} className="text-gray-400" />
                             <input autoFocus type="text" placeholder="New Child Name" className="border rounded px-2 py-1 text-sm flex-1" value={addChildInputValue} onChange={e => setAddChildInputValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !isImeComposing(e)) handleMasterAddChild(node.name, addChildInputValue); if (e.key === 'Escape' && !isImeComposing(e)) setAddingChildTo(null); }} />
                            <button onClick={() => handleMasterAddChild(node.name, addChildInputValue)} className="bg-blue-600 text-white px-2 py-1 rounded text-xs">Add</button>
                            <button onClick={() => setAddingChildTo(null)} className="text-gray-500"><X size={14}/></button>
                       </div>
                  )}
                  {node.children.length > 0 && (
                      renderGlobalRoleTree(node.children.map(childName => { const grandChildren = (Object.values(masterRoles) as MasterRoleDef[]).filter((r: MasterRoleDef) => r.parentName === childName).map((r: MasterRoleDef) => r.name); return { name: childName, children: grandChildren }; }), selectionSet, onToggle, depth + 1)
                  )}
              </React.Fragment>
          ))}
          </>
      );
  };

  const renderCurrentMapRoleManager = () => {
      const { tree } = buildTreeFromMap(masterRoles);
      return (
          <div className="flex-1 flex flex-col min-h-0">
               <div className="flex-1 overflow-y-auto border border-gray-100 rounded p-2 mb-4" role="list" aria-label="Actor order">
                   {Object.keys(masterRoles).length === 0 && <p className="text-xs text-gray-400 text-center py-4">No actors defined in Master List.</p>}
                    {renderGlobalRoleTree(tree, tempSelectedRoleNames, handleMasterToggle)}
               </div>
               <div className="pt-2 border-t flex-shrink-0">
                    <div className="flex space-x-2">
                         <input type="text" placeholder="New Root Actor Name" className="flex-1 border rounded px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-500" value={newRootActorName} onChange={(e) => setNewRootActorName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !isImeComposing(e)) handleMasterAddRoot(newRootActorName); }} />
                        <button onClick={() => handleMasterAddRoot(newRootActorName)} className="bg-blue-600 text-white px-2 rounded hover:bg-blue-700 text-xs">Create Root</button>
                    </div>
               </div>
               <div className="flex justify-end space-x-2 mt-4 pt-2 border-t">
                    <button onClick={() => setIsActorManagerOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded border border-gray-300 text-sm">Cancel</button>
                    <button onClick={handleApplyRoles} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm">Apply Changes</button>
               </div>
          </div>
      );
  };

  /** Creates an object using the current toolbar border defaults. */
  const createNode = (type: NodeType, x: number, y: number, noId: boolean = false) => {
    const defaultSize = DEFAULT_NODE_SIZE[type];
    let width = defaultSize.WIDTH;
    let height = defaultSize.HEIGHT;
    if (type === NodeType.UNIT_PROCESS) { height = noId ? 30 : 50; }
    if (type === NodeType.TEXT_INPUT) { height = 20; }

    const newNode: NodeData = {
      ID: generateId('node'), TYPE: type, PARENT_ID: currentViewId, X: x, Y: y, WIDTH: width, HEIGHT: height,
      LABEL: type === NodeType.UNIT_PROCESS ? 'New Process' : 
             type === NodeType.GROUP_DIVISION ? 'New Division' : 
             type === NodeType.START ? 'Start' : type === NodeType.END ? 'End' : 
             type === NodeType.TEXT_INPUT ? 'Text Input' : type === NodeType.TEXT_OUTPUT ? 'New Output' : 'New Object',
      PROCESS_ID: (type === NodeType.UNIT_PROCESS && !noId) ? 'P-New' : undefined,
      HELP_VISIBLE: type === NodeType.HELP ? false : undefined,
      BACKGROUND_COLOR: defaultFillColor ?? (type === NodeType.TEXT_INPUT ? 'transparent' : (type === NodeType.TEXT_OUTPUT ? '#ffffff' : undefined)),
      BORDER_COLOR: defaultStrokeColor ?? (type === NodeType.TEXT_INPUT ? 'transparent' : undefined),
      TEXT_COLOR: defaultTextColor ?? undefined,
      BORDER_STYLE: defaultLineStyle,
      BORDER_WIDTH: defaultLineWidth
    };
    updateDiagram({ NODES: [...activeDiagram.NODES, newNode] });
    setSelectedNodeIds(new Set([newNode.ID]));
    setIsSidebarOpen(true);
    setToolMode('SELECT'); 
  };

  const updateNode = (id: string, updates: Partial<NodeData>) => {
    const newNodes = activeDiagram.NODES.map(n => n.ID === id ? { ...n, ...updates } : n);
    updateDiagram({ NODES: newNodes });
  };

  const moveNodes = (updates: {id: string, x: number, y: number}[]) => {
    const nodeMap = new Map(updates.map(u => [u.id, u]));
    const newNodes = activeDiagram.NODES.map(n => {
        const update = nodeMap.get(n.ID);
        if (update) return { ...n, X: update.x, Y: update.y };
        return n;
    });
    updateDiagram({ NODES: newNodes });
  };

  const resizeNode = (id: string, x: number, y: number, width: number, height: number) => {
      updateNode(id, { X: x, Y: y, WIDTH: width, HEIGHT: height });
  };

  const deleteNode = (id: string) => {
      const remainingNodes = activeDiagram.NODES.filter(n => n.ID !== id);
      const remainingLinks = activeDiagram.LINKS.filter(l => l.SOURCE_ID !== id && l.TARGET_ID !== id);
      updateDiagram({ NODES: remainingNodes, LINKS: remainingLinks });
      setSelectedNodeIds(new Set());
  };
  
  const ungroupNode = (id: string) => {
      const node = activeDiagram.NODES.find(n => n.ID === id);
      if (node && node.PARENT_ID) {
          const parentNode = activeDiagram.NODES.find(p => p.ID === node.PARENT_ID);
          const grandParentId = parentNode ? parentNode.PARENT_ID : null;
          updateNode(id, { PARENT_ID: grandParentId });
      }
  };

  /** Wraps the selected objects in a new group using the current toolbar style defaults. */
  const handleGroupNodes = () => {
    if (selectedNodeIds.size < 2) return;
    const nodesToGroup = activeDiagram.NODES.filter(n => selectedNodeIds.has(n.ID));
    if (nodesToGroup.length === 0) return;

    let minX = Infinity, minY = Infinity;
    nodesToGroup.forEach(n => { if (n.X < minX) minX = n.X; if (n.Y < minY) minY = n.Y; });

    const groupNodeId = generateId('node');
    const groupNode: NodeData = {
        ID: groupNodeId, TYPE: NodeType.GROUP_PROCESS, PARENT_ID: currentViewId, X: minX, Y: minY,
        WIDTH: 160, HEIGHT: 50, LABEL: 'New Group', PROCESS_ID: '',
        BACKGROUND_COLOR: defaultFillColor ?? undefined,
        BORDER_COLOR: defaultStrokeColor ?? undefined,
        TEXT_COLOR: defaultTextColor ?? undefined,
        BORDER_STYLE: defaultLineStyle,
        BORDER_WIDTH: defaultLineWidth,
    };

    const newNodes = activeDiagram.NODES.map(n => { if (selectedNodeIds.has(n.ID)) return { ...n, PARENT_ID: groupNodeId }; return n; });
    newNodes.push(groupNode);
    const newLinks = activeDiagram.LINKS.map(l => { if (selectedNodeIds.has(l.SOURCE_ID) && selectedNodeIds.has(l.TARGET_ID)) return { ...l, PARENT_ID: groupNodeId }; return l; });

    updateDiagram({ NODES: newNodes, LINKS: newLinks });
    setSelectedNodeIds(new Set([groupNodeId])); setSelectedLinkIds(new Set());
  };

  /** Creates a connector using the current toolbar line defaults. */
  const addLink = (sourceId: string, targetId: string) => {
    const newLink: LinkData = {
      ID: generateId('link'), 
      SOURCE_ID: sourceId, 
      TARGET_ID: targetId, 
      PARENT_ID: currentViewId, 
      ...DEFAULT_NEW_LINK,
      STYLE: defaultLineStyle,
      LINE_WIDTH: defaultLineWidth,
      COLOR: defaultStrokeColor ?? DEFAULT_NEW_LINK.COLOR,
      END_MARKER: defaultArrowShape,
      TYPE: toolMode === 'CONNECT_STRAIGHT' ? LinkType.STRAIGHT : LinkType.ELBOW
    };
    updateDiagram({ LINKS: [...activeDiagram.LINKS, newLink] });
    setToolMode('SELECT'); 
  };

  const deleteLink = (id: string) => {
      const remainingLinks = activeDiagram.LINKS.filter(l => l.ID !== id);
      updateDiagram({ LINKS: remainingLinks });
      setSelectedLinkIds(new Set());
  };

  const updateRole = (id: string, updates: Partial<Role>) => {
    const newRoles = activeDiagram.ROLES.map(r => r.ID === id ? { ...r, ...updates } : r);
    updateDiagram({ ROLES: newRoles });
  };

  const reorderRoles = (draggedId: string, targetId: string) => {
      const roles = [...activeDiagram.ROLES];
      const fromRole = roles.find(r => r.ID === draggedId);
      const toRole = roles.find(r => r.ID === targetId);
      if (!fromRole || !toRole || fromRole.PARENT_ID !== toRole.PARENT_ID) return;

      const siblings = roles.filter(r => r.PARENT_ID === fromRole.PARENT_ID).sort((a,b) => a.ORDER - b.ORDER);
      const fromIndex = siblings.findIndex(r => r.ID === draggedId);
      const toIndex = siblings.findIndex(r => r.ID === targetId);
      if (fromIndex < 0 || toIndex < 0) return;

      const [moved] = siblings.splice(fromIndex, 1);
      siblings.splice(toIndex, 0, moved);
      siblings.forEach((r, idx) => { r.ORDER = idx; const mainIdx = roles.findIndex(x => x.ID === r.ID); if(mainIdx >= 0) roles[mainIdx] = r; });
      updateDiagram({ ROLES: roles });
  };

  const deleteRole = (id: string) => {
      const toDelete = new Set<string>([id]);
      const findChildren = (pid: string) => { activeDiagram.ROLES.forEach(r => { if (r.PARENT_ID === pid) { toDelete.add(r.ID); findChildren(r.ID); } }); };
      findChildren(id);
      updateDiagram({ ROLES: activeDiagram.ROLES.filter(r => !toDelete.has(r.ID)) });
  };

  const addPhase = (name: string) => {
      if (!name.trim()) return;
      // Add currentViewId as PARENT_ID to support nested phases
      const newPhase: Phase = { 
          ID: generateId('phase'), 
          NAME: name, 
          WIDTH: 200, 
          HEIGHT: DEFAULT_PHASE_HEIGHT, 
          ORDER: visiblePhases.length,
          PARENT_ID: currentViewId 
      };
      updateDiagram({ PHASES: [...(activeDiagram.PHASES || []), newPhase] });
      setNewPhaseName('');
  };

  const updatePhase = (id: string, updates: Partial<Phase>) => {
      const newPhases = (activeDiagram.PHASES || []).map(p => p.ID === id ? { ...p, ...updates } : p);
      updateDiagram({ PHASES: newPhases });
  };

  /** Resizes a leaf role against its following role while keeping all role lanes within the paper height. */
  const handleRoleResize = (id: string, requestedHeight: number) => {
      const paper = getPaperDimensions(activeDiagram.PAPER_SIZE);
      const phaseHeaderHeight = visiblePhases.length > 0 ? (activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT) : 0;
      const leafRoles = getLeafRolesInDisplayOrder(activeDiagram.ROLES);
      const roleHeights = resizeBoundedSegments(
          leafRoles.map(role => ({ id: role.ID, size: role.HEIGHT, minimum: 50 })),
          id,
          requestedHeight,
          paper.height - phaseHeaderHeight,
      );
      const resizedRoles = activeDiagram.ROLES.map(role => {
          const resizedHeight = roleHeights.get(role.ID);
          return resizedHeight === undefined ? role : { ...role, HEIGHT: resizedHeight };
      });

      updateDiagram({ ROLES: resizedRoles });
  };

  /** Resizes a phase against its following phase while keeping the phase row within the paper width. */
  const handlePhaseResize = (id: string, requestedWidth: number) => {
      const paper = getPaperDimensions(activeDiagram.PAPER_SIZE);
      const availableWidth = paper.width - getRoleHeaderWidth(activeDiagram.ROLES);
      const phaseWidths = resizeBoundedSegments(
          visiblePhases.map(phase => ({ id: phase.ID, size: phase.WIDTH, minimum: 50 })),
          id,
          requestedWidth,
          availableWidth,
      );
      const resizedPhases = (activeDiagram.PHASES || []).map(phase => {
          const resizedWidth = phaseWidths.get(phase.ID);
          return resizedWidth === undefined ? phase : { ...phase, WIDTH: resizedWidth };
      });

      updateDiagram({ PHASES: resizedPhases });
  };

  /** Resizes the phase header against the first visible role without exceeding the paper height. */
  const handlePhaseHeightChange = (requestedHeight: number) => {
      const paper = getPaperDimensions(activeDiagram.PAPER_SIZE);
      const leafRoles = getLeafRolesInDisplayOrder(activeDiagram.ROLES);
      const verticalSegments = [
          { id: PHASE_HEADER_SEGMENT_ID, size: activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT, minimum: 30 },
          ...leafRoles.map(role => ({ id: role.ID, size: role.HEIGHT, minimum: 50 })),
      ];
      const resizedSegments = resizeBoundedSegments(verticalSegments, PHASE_HEADER_SEGMENT_ID, requestedHeight, paper.height);
      const resizedRoles = activeDiagram.ROLES.map(role => {
          const resizedHeight = resizedSegments.get(role.ID);
          return resizedHeight === undefined ? role : { ...role, HEIGHT: resizedHeight };
      });

      updateDiagram({
          PHASE_HEIGHT: resizedSegments.get(PHASE_HEADER_SEGMENT_ID) ?? DEFAULT_PHASE_HEIGHT,
          ROLES: resizedRoles,
      });
  };

  /** Fits phases and roles to a newly selected paper size before persisting the page change. */
  const handlePaperSizeChange = (paperSize: DiagramData['PAPER_SIZE']) => {
      if (!paperSize) return;
      const paper = getPaperDimensions(paperSize);
      const phaseWidths = fitBoundedSegments(
          visiblePhases.map(phase => ({ id: phase.ID, size: phase.WIDTH, minimum: 50 })),
          paper.width - getRoleHeaderWidth(activeDiagram.ROLES),
      );
      const leafRoles = getLeafRolesInDisplayOrder(activeDiagram.ROLES);
      const hasPhases = visiblePhases.length > 0;
      const verticalSegments = [
          ...(hasPhases ? [{ id: PHASE_HEADER_SEGMENT_ID, size: activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT, minimum: 30 }] : []),
          ...leafRoles.map(role => ({ id: role.ID, size: role.HEIGHT, minimum: 50 })),
      ];
      const fittedVerticalSegments = fitBoundedSegments(verticalSegments, paper.height);
      const resizedPhases = (activeDiagram.PHASES || []).map(phase => {
          const resizedWidth = phaseWidths.get(phase.ID);
          return resizedWidth === undefined ? phase : { ...phase, WIDTH: resizedWidth };
      });
      const resizedRoles = activeDiagram.ROLES.map(role => {
          const resizedHeight = fittedVerticalSegments.get(role.ID);
          return resizedHeight === undefined ? role : { ...role, HEIGHT: resizedHeight };
      });

      updateDiagram({
          PAPER_SIZE: paperSize,
          PHASE_HEIGHT: hasPhases
              ? (fittedVerticalSegments.get(PHASE_HEADER_SEGMENT_ID) ?? DEFAULT_PHASE_HEIGHT)
              : activeDiagram.PHASE_HEIGHT,
          PHASES: resizedPhases,
          ROLES: resizedRoles,
      });
  };

  /** Reorders phases in the current view and persists their sibling ORDER values. */
  const reorderPhases = (draggedId: string, targetId: string) => {
      if (!draggedId || draggedId === targetId) return;
      const reorderedVisiblePhases = visiblePhases.map(phase => ({ ...phase }));
      const fromIndex = reorderedVisiblePhases.findIndex(phase => phase.ID === draggedId);
      const toIndex = reorderedVisiblePhases.findIndex(phase => phase.ID === targetId);
      if (fromIndex < 0 || toIndex < 0) return;

      const [movedPhase] = reorderedVisiblePhases.splice(fromIndex, 1);
      reorderedVisiblePhases.splice(toIndex, 0, movedPhase);
      const orderById = new Map(reorderedVisiblePhases.map((phase, index) => [phase.ID, index]));
      const newPhases = (activeDiagram.PHASES || []).map(phase => {
          const nextOrder = orderById.get(phase.ID);
          return nextOrder === undefined ? phase : { ...phase, ORDER: nextOrder };
      });
      updateDiagram({ PHASES: newPhases });
  };

  const deletePhase = (id: string) => {
      const newPhases = (activeDiagram.PHASES || []).filter(p => p.ID !== id);
      updateDiagram({ PHASES: newPhases });
  };

  const handleAlign = (alignment: string) => {
      if (selectedNodeIds.size < 2) return;
      const nodesToAlign = activeDiagram.NODES.filter(n => selectedNodeIds.has(n.ID));
      if (nodesToAlign.length === 0) return;

      let minX = Infinity, minY = Infinity;
      let maxRight = -Infinity, maxBottom = -Infinity;
      nodesToAlign.forEach(n => { minX = Math.min(minX, n.X); minY = Math.min(minY, n.Y); maxRight = Math.max(maxRight, n.X + n.WIDTH); maxBottom = Math.max(maxBottom, n.Y + n.HEIGHT); });

      const centerX = (minX + maxRight) / 2;
      const centerY = (minY + maxBottom) / 2;

      const newNodes = activeDiagram.NODES.map(node => {
          if (!selectedNodeIds.has(node.ID)) return node;
          let newX = node.X; let newY = node.Y;
          switch (alignment) {
              case 'left': newX = minX; break;
              case 'right': newX = maxRight - node.WIDTH; break;
              case 'h-center': newX = centerX - (node.WIDTH / 2); break;
              case 'top': newY = minY; break;
              case 'bottom': newY = maxBottom - node.HEIGHT; break;
              case 'v-center': newY = centerY - (node.HEIGHT / 2); break;
          }
          return { ...node, X: newX, Y: newY };
      });
      updateDiagram({ NODES: newNodes });
  };

  const handleCanvasClick = (e: React.MouseEvent, x: number, y: number) => {
      if (toolMode.startsWith('CREATE_')) {
          let type: NodeType;
          switch(toolMode) {
              case 'CREATE_UNIT_PROCESS': type = NodeType.UNIT_PROCESS; break;
              case 'CREATE_UNIT_PROCESS_NO_ID': type = NodeType.UNIT_PROCESS; break;
              case 'CREATE_GROUP_PROCESS': type = NodeType.GROUP_PROCESS; break;
              case 'CREATE_GROUP_DIVISION': type = NodeType.GROUP_DIVISION; break;
              case 'CREATE_DECISION': type = NodeType.DECISION; break;
              case 'CREATE_HELP': type = NodeType.HELP; break;
              case 'CREATE_START': type = NodeType.START; break;
              case 'CREATE_END': type = NodeType.END; break;
              case 'CREATE_TEXT_INPUT': type = NodeType.TEXT_INPUT; break;
              case 'CREATE_TEXT_OUTPUT': type = NodeType.TEXT_OUTPUT; break;
              default: return;
          }

          const defaultSize = DEFAULT_NODE_SIZE[type];
          let w = defaultSize.WIDTH;
          let h = defaultSize.HEIGHT;
          
          if (toolMode === 'CREATE_UNIT_PROCESS_NO_ID') {
              h = 30; 
          } else if (type === NodeType.TEXT_INPUT) {
              h = 20;
          }

          createNode(type, x - (w / 2), y - (h / 2), toolMode === 'CREATE_UNIT_PROCESS_NO_ID');
      } else {
          setSelectedNodeIds(new Set());
          setSelectedLinkIds(new Set());
          setSelectedPhaseId(null);
          setSelectedRoleId(null);
          setIsSidebarOpen(false);
          setIsObjectListMode(false); 
      }
  };

  const handleNavigate = (viewId: string | null) => {
      if (viewId === null) { setCurrentViewId(null); setViewStack([]); } 
      else {
          const node = activeDiagram.NODES.find(n => n.ID === viewId);
          if (node) {
               const stack = [];
               let curr: NodeData | undefined = node;
               while(curr) { stack.unshift({ id: curr.ID, name: curr.LABEL }); const pid = curr.PARENT_ID; curr = pid ? activeDiagram.NODES.find(n => n.ID === pid) : undefined; }
               setViewStack(stack);
               setCurrentViewId(viewId);
          }
      }
      setSelectedNodeIds(new Set()); setSelectedLinkIds(new Set()); setSelectedPhaseId(null); setSelectedRoleId(null);
  };

  const handleDownloadSvg = () => {
    const svgElement = document.getElementById('process-map-svg');
    if (!svgElement) return;
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(svgElement);
    if (!source.match(/^<\?xml/)) { source = '<?xml version="1.0" standalone="no"?>\r\n' + source; }
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(source);
    const downloadLink = document.createElement("a");
    downloadLink.href = url;
    downloadLink.download = `${activeDiagram.NAME.replace(/\s+/g, '_')}.svg`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  const handleContextMenu = (e: React.MouseEvent, type: 'CANVAS' | 'NODE' | 'LINK' | 'ROLE' | 'MINIMAP', id?: string) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({
          visible: true,
          x: e.clientX,
          y: e.clientY,
          targetType: type,
          targetId: id,
          diagramId: type === 'MINIMAP' ? id : undefined
      });
  };

  const getContextMenuOptions = () => {
      const items = [];
      const { targetType, targetId, svgX, svgY } = contextMenu;

      if (selectedNodeIds.size > 1 && (targetType === 'NODE' || targetType === 'CANVAS' || targetType === 'ROLE')) {
           items.push({ label: 'Group Selected Objects', onClick: handleGroupNodes });
           items.push({ separator: true, label: '', onClick: () => {} });
      }

      if (targetType === 'NODE' && targetId) {
          const node = activeDiagram.NODES.find(n => n.ID === targetId);
          if (node) {
              const isGroupChild = !!node.PARENT_ID;
              const isDivision = node.TYPE === NodeType.GROUP_DIVISION;

              const addColorOptions = () => {
                   const prefix = isDivision ? "Division Body " : "";
                   items.push({ 
                       label: `Change ${prefix}Border Color`, 
                       onClick: () => openColorPicker(`${prefix}Border Color`, node.BORDER_COLOR || '#374151', (c) => updateNode(node.ID, { BORDER_COLOR: c })) 
                   });
                   items.push({ 
                       label: `Change ${prefix}Fill Color`, 
                       onClick: () => openColorPicker(`${prefix}Fill Color`, node.BACKGROUND_COLOR || '#ffffff', (c) => updateNode(node.ID, { BACKGROUND_COLOR: c }))
                   });
                   if (!isDivision) {
                       items.push({ 
                           label: 'Change Text Color', 
                           onClick: () => openColorPicker('Text Color', node.TEXT_COLOR || '#000000', (c) => updateNode(node.ID, { TEXT_COLOR: c }))
                       });
                   }
              };
              switch(node.TYPE) {
                  case NodeType.UNIT_PROCESS: case NodeType.GROUP_PROCESS: case NodeType.DECISION: case NodeType.HELP: case NodeType.GROUP_DIVISION: case NodeType.TEXT_INPUT: case NodeType.TEXT_OUTPUT:
                      if (node.TYPE === NodeType.GROUP_PROCESS) { items.push({ label: 'Open View (Drill Down)', onClick: () => handleNavigate(node.ID) }); items.push({ separator: true, label: '', onClick: () => {} }); }
                      addColorOptions();
                      if (node.TYPE === NodeType.GROUP_DIVISION) {
                        items.push({ separator: true, label: '', onClick: () => {} });
                        items.push({ label: 'Border: Solid', onClick: () => updateNode(node.ID, { BORDER_STYLE: LineStyle.SOLID }) });
                        items.push({ label: 'Border: Dashed', onClick: () => updateNode(node.ID, { BORDER_STYLE: LineStyle.DASHED }) });
                        items.push({ label: 'Border: Dotted', onClick: () => updateNode(node.ID, { BORDER_STYLE: LineStyle.DOTTED }) });
                        
                        items.push({ separator: true, label: '', onClick: () => {} });
                        items.push({ label: 'Name Tag: Rounded', onClick: () => updateNode(node.ID, { HEADER_SHAPE: 'ROUNDED' }) });
                        items.push({ label: 'Name Tag: Rectangle', onClick: () => updateNode(node.ID, { HEADER_SHAPE: 'RECT' }) });
                        items.push({ 
                           label: 'Change Name Tag Fill', 
                           onClick: () => openColorPicker('Name Tag Fill', node.HEADER_COLOR || 'transparent', (c) => updateNode(node.ID, { HEADER_COLOR: c })) 
                        });
                        items.push({ 
                           label: 'Change Name Tag Border', 
                           onClick: () => openColorPicker('Name Tag Border', node.HEADER_BORDER_COLOR || 'transparent', (c) => updateNode(node.ID, { HEADER_BORDER_COLOR: c })) 
                        });
                        items.push({ 
                           label: 'Change Name Tag Text', 
                           onClick: () => openColorPicker('Name Tag Text', node.HEADER_TEXT_COLOR || node.TEXT_COLOR || '#000000', (c) => updateNode(node.ID, { HEADER_TEXT_COLOR: c })) 
                        });
                      }
                      items.push({ separator: true, label: '', onClick: () => {} });
                      items.push({ label: 'Delete', danger: true, onClick: () => deleteNode(node.ID) });
                      if (isGroupChild) { items.push({ label: 'Ungroup (Remove from Parent)', onClick: () => ungroupNode(node.ID) }); }
                      break;
                  case NodeType.START: case NodeType.END:
                      addColorOptions(); items.push({ separator: true, label: '', onClick: () => {} }); items.push({ label: 'Delete', danger: true, onClick: () => deleteNode(node.ID) }); break;
              }
          }
      } else if (targetType === 'LINK' && targetId) {
           const link = activeDiagram.LINKS.find(l => l.ID === targetId);
           if (link) {
              if (link.TYPE === LinkType.STRAIGHT) {
                  const sNode = activeDiagram.NODES.find(n => n.ID === link.SOURCE_ID); const tNode = activeDiagram.NODES.find(n => n.ID === link.TARGET_ID);
                  if (sNode && tNode) {
                    const dx = Math.abs((sNode.X + sNode.WIDTH/2) - (tNode.X + tNode.WIDTH/2)); const dy = Math.abs((sNode.Y + sNode.HEIGHT/2) - (tNode.Y + tNode.HEIGHT/2)); const isHorizontal = dx > dy;
                    if (isHorizontal) {
                        items.push({ label: 'Make Horizontal', onClick: () => { const sAnchor = link.SOURCE_ANCHOR || { X: (sNode.X < tNode.X ? 1 : 0), Y: 0.5 }; const sourceAbs = getAbsoluteAnchor(sNode, sAnchor); const targetRelY = (sourceAbs.Y - tNode.Y) / tNode.HEIGHT; const tAnchorX = sNode.X < tNode.X ? 0 : 1; updateLink(link.ID, { SOURCE_ANCHOR: sAnchor, TARGET_ANCHOR: { X: tAnchorX, Y: targetRelY } }); } });
                    } else {
                        items.push({ label: 'Make Vertical', onClick: () => { const sAnchor = link.SOURCE_ANCHOR || { X: 0.5, Y: (sNode.Y < tNode.Y ? 1 : 0) }; const sourceAbs = getAbsoluteAnchor(sNode, sAnchor); const targetRelX = (sourceAbs.X - tNode.X) / tNode.WIDTH; const tAnchorY = sNode.Y < tNode.Y ? 0 : 1; updateLink(link.ID, { SOURCE_ANCHOR: sAnchor, TARGET_ANCHOR: { X: targetRelX, Y: tAnchorY } }); } });
                    }
                    items.push({ separator: true, label: '', onClick: () => {} });
                  }
              }
              items.push({ 
                  label: 'Change Line Color', 
                  onClick: () => openColorPicker('Line Color', link.COLOR || '#000000', (c) => updateLink(link.ID, { COLOR: c })) 
              });
              items.push({ separator: true, label: '', onClick: () => {} });
              items.push({ label: 'Type: Straight', onClick: () => updateLink(link.ID, { TYPE: LinkType.STRAIGHT }) });
              items.push({ label: 'Type: Elbow (Broken)', onClick: () => updateLink(link.ID, { TYPE: LinkType.ELBOW }) });
              items.push({ separator: true, label: '', onClick: () => {} });
              items.push({ label: 'Style: Solid', onClick: () => updateLink(link.ID, { STYLE: LineStyle.SOLID }) });
              items.push({ label: 'Style: Dashed', onClick: () => updateLink(link.ID, { STYLE: LineStyle.DASHED }) });
              items.push({ label: 'Style: Dotted', onClick: () => updateLink(link.ID, { STYLE: LineStyle.DOTTED }) });
              items.push({ separator: true, label: '', onClick: () => {} });
              items.push({ label: 'End: Arrow', onClick: () => updateLink(link.ID, { END_MARKER: ArrowShape.ARROW }) });
              items.push({ label: 'End: Filled Triangle', onClick: () => updateLink(link.ID, { END_MARKER: ArrowShape.TRIANGLE_FILLED }) });
              items.push({ label: 'End: Empty Triangle', onClick: () => updateLink(link.ID, { END_MARKER: ArrowShape.TRIANGLE_EMPTY }) });
              items.push({ separator: true, label: '', onClick: () => {} });
              items.push({ label: 'Delete Connection', danger: true, onClick: () => deleteLink(link.ID) });
           }
      } else if (targetType === 'CANVAS' || targetType === 'ROLE') {
           const x = svgX || 0; const y = svgY || 0;
           const createAtMouse = (type: NodeType, noId: boolean = false) => { const size = DEFAULT_NODE_SIZE[type]; const w = size.WIDTH; const h = type === NodeType.UNIT_PROCESS ? (noId ? 30 : 50) : size.HEIGHT; createNode(type, x - w/2, y - h/2, noId); };
           items.push({ label: 'Create Unit Process (ID)', onClick: () => createAtMouse(NodeType.UNIT_PROCESS) });
           items.push({ label: 'Create Unit Process (No ID)', onClick: () => createAtMouse(NodeType.UNIT_PROCESS, true) });
           items.push({ label: 'Create Group', onClick: () => createAtMouse(NodeType.GROUP_PROCESS) });
           items.push({ label: 'Create Division', onClick: () => createAtMouse(NodeType.GROUP_DIVISION) });
           items.push({ label: 'Create Decision', onClick: () => createAtMouse(NodeType.DECISION) });
           items.push({ label: 'Create Text Input (Annotation)', onClick: () => createAtMouse(NodeType.TEXT_INPUT) });
           items.push({ label: 'Create Text Output (Document)', onClick: () => createAtMouse(NodeType.TEXT_OUTPUT) });
           items.push({ separator: true, label: '', onClick: () => {} });
           items.push({ label: 'Create Start', onClick: () => createAtMouse(NodeType.START) });
           items.push({ label: 'Create End', onClick: () => createAtMouse(NodeType.END) });
           items.push({ label: 'Create Help', onClick: () => createAtMouse(NodeType.HELP) });
           if (targetType === 'ROLE' && targetId) {
               const role = activeDiagram.ROLES.find(r => r.ID === targetId);
               items.push({ separator: true, label: '', onClick: () => {} });
               items.push({ 
                   label: 'Change Actor Color', 
                   onClick: () => openColorPicker('Actor Color', role?.COLOR || '#f3f4f6', (c) => updateRole(targetId, { COLOR: c })) 
               });
               items.push({ 
                   label: 'Change Text Color', 
                   onClick: () => openColorPicker('Text Color', role?.TEXT_COLOR || '#000000', (c) => updateRole(targetId, { TEXT_COLOR: c })) 
               });
               items.push({ label: 'Delete Actor', danger: true, onClick: () => deleteRole(targetId) });
           }
           if (targetType === 'CANVAS') {
               items.push({ separator: true, label: '', onClick: () => {} });
               items.push({ label: 'Reset View', onClick: () => handleNavigate(null) });
           }
      } else if (targetType === 'MINIMAP' && targetId) {
          items.push({ label: 'Duplicate', onClick: () => duplicateDiagram(targetId) });
          items.push({ separator: true, label: '', onClick: () => {} });
          items.push({ label: 'Delete', danger: true, onClick: () => { if (confirm('Are you sure you want to delete this Process Map?')) deleteDiagram(targetId); } });
      }
      return items;
  };

  /** Applies a line pattern to selected objects/connectors and updates the creation default. */
  const handleLineStyleChange = (style: LineStyle) => {
      setDefaultLineStyle(style);
      if (selectedNodeIds.size === 0 && selectedLinkIds.size === 0) return;

      updateDiagram({
          NODES: activeDiagram.NODES.map(node => selectedNodeIds.has(node.ID) ? { ...node, BORDER_STYLE: style } : node),
          LINKS: activeDiagram.LINKS.map(link => selectedLinkIds.has(link.ID) ? { ...link, STYLE: style } : link),
      });
  };

  /** Applies a line thickness to selected objects/connectors and updates the creation default. */
  const handleLineWidthChange = (width: number) => {
      const normalizedWidth = Math.min(5, Math.max(1, width));
      setDefaultLineWidth(normalizedWidth);
      if (selectedNodeIds.size === 0 && selectedLinkIds.size === 0) return;

      updateDiagram({
          NODES: activeDiagram.NODES.map(node => selectedNodeIds.has(node.ID) ? { ...node, BORDER_WIDTH: normalizedWidth } : node),
          LINKS: activeDiagram.LINKS.map(link => selectedLinkIds.has(link.ID) ? { ...link, LINE_WIDTH: normalizedWidth } : link),
      });
  };

  const toolbarSelectedNode = activeDiagram.NODES.find(node => selectedNodeIds.has(node.ID));
  const toolbarSelectedLink = activeDiagram.LINKS.find(link => selectedLinkIds.has(link.ID));
  const toolbarSelectedRole = activeDiagram.ROLES.find(role => role.ID === selectedRoleId);
  const activeToolbarLineStyle = toolbarSelectedNode?.BORDER_STYLE ?? toolbarSelectedLink?.STYLE ?? defaultLineStyle;
  const activeToolbarLineWidth = toolbarSelectedNode?.BORDER_WIDTH ?? toolbarSelectedLink?.LINE_WIDTH ?? defaultLineWidth;
  const activeToolbarFillColor = toolbarSelectedNode?.BACKGROUND_COLOR ?? toolbarSelectedRole?.COLOR ?? defaultFillColor ?? '#ffffff';
  const activeToolbarStrokeColor = toolbarSelectedNode?.BORDER_COLOR ?? toolbarSelectedLink?.COLOR ?? defaultStrokeColor ?? COLORS.nodeBorder;
  const activeToolbarTextColor = toolbarSelectedNode?.TEXT_COLOR ?? toolbarSelectedRole?.TEXT_COLOR ?? defaultTextColor ?? '#1f2937';

  return (
    <div className="flex flex-col h-screen overflow-hidden text-gray-800 font-sans select-none">
      <Toolbar 
        user={user}
        projectInfo={projectInfo} currentTool={toolMode} onSetTool={setToolMode} onAddProcessMap={initAddDiagram} onManageActors={initActorManager} onManagePhases={() => setIsPhaseManagerOpen(true)} onAlign={handleAlign} 
        onOpenColorPicker={handleToolbarColorAction}
        activeLineStyle={activeToolbarLineStyle}
        activeLineWidth={activeToolbarLineWidth}
        activeFillColor={activeToolbarFillColor}
        activeStrokeColor={activeToolbarStrokeColor}
        activeTextColor={activeToolbarTextColor}
        activeArrowShape={selectedLinkIds.size === 1 ? (activeDiagram.LINKS.find(l => l.ID === Array.from(selectedLinkIds)[0])?.END_MARKER || defaultArrowShape) : defaultArrowShape}
        onLineStyleChange={handleLineStyleChange}
        onLineWidthChange={handleLineWidthChange}
        onArrowShapeChange={(s) => {
            setDefaultArrowShape(s);
            selectedLinkIds.forEach(id => updateLink(id, { END_MARKER: s }));
        }}
        onExport={() => { 
            const enrichDiagramPaths = (diagram: DiagramData): DiagramData => {
                const nodes = diagram.NODES;
                const links = diagram.LINKS;
                const hideIds = diagram.HIDE_PROCESS_IDS;

                const getEffectiveNode = (n: NodeData) => {
                    if (hideIds && n.TYPE === NodeType.UNIT_PROCESS && n.PROCESS_ID) {
                        return { ...n, HEIGHT: Math.max(30, n.HEIGHT - 20) };
                    }
                    return n;
                };

                const linksByView: Record<string, LinkData[]> = {};
                links.forEach(l => {
                    const pid = l.PARENT_ID || 'root';
                    if(!linksByView[pid]) linksByView[pid] = [];
                    linksByView[pid].push(l);
                });

                const newLinks = [...links];

                Object.keys(linksByView).forEach(pid => {
                    const viewLinks = linksByView[pid];
                    const parentId = pid === 'root' ? null : pid;
                    const viewNodes = nodes.filter(n => n.PARENT_ID === parentId).map(getEffectiveNode);

                    const layouts = viewLinks.map(link => {
                        const sNode = viewNodes.find(n => n.ID === link.SOURCE_ID);
                        const tNode = viewNodes.find(n => n.ID === link.TARGET_ID);
                        if (!sNode || !tNode) return null;
                        return { linkId: link.ID, info: getLinkPathInfo(sNode, tNode, link) };
                    }).filter(x => x !== null) as { linkId: string, info: any }[];

                    layouts.forEach(item => {
                        const otherPaths = layouts
                            .filter(x => x.linkId !== item.linkId)
                            .map(x => x.info.path);
                        const finalPath = generatePathWithJumps(item.info.points, otherPaths) || item.info.path;
                        const idx = newLinks.findIndex(l => l.ID === item.linkId);
                        if (idx !== -1) {
                            newLinks[idx] = { ...newLinks[idx], PATH: finalPath };
                        }
                    });
                });
                return { ...diagram, LINKS: newLinks };
            };

            const exportData = diagrams.map(enrichDiagramPaths);
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2)); 
            const node = document.createElement('a'); 
            node.setAttribute("href", dataStr); 
            node.setAttribute("download", "process_maps.json"); 
            document.body.appendChild(node); 
            node.click(); 
            node.remove(); 
        }}
        onImport={(file) => { const reader = new FileReader(); reader.onload = (e) => { try { const json = JSON.parse(e.target?.result as string); if (Array.isArray(json)) setDiagrams(json); } catch(err) { console.error("Invalid JSON"); } }; reader.readAsText(file); }}
        onDownloadImage={handleDownloadSvg} onSaveData={handleSaveData} onNewProject={() => setIsProjectFormOpen(true)} onEditProject={() => setIsProjectFormOpen(true)} onLoadProject={handleLoadProjectList} 
        onLoginClick={() => setAuthModal({ isOpen: true, mode: 'LOGIN' })} onSignupClick={() => setAuthModal({ isOpen: true, mode: 'SIGNUP' })} onLogout={handleLogout}
        onEditUser={handleEditUser}
        isObjectListMode={isObjectListMode}
        onToggleObjectList={handleToggleObjectList}
      />
      
      <div className="flex flex-1 overflow-hidden">
        <SidebarLeft 
          diagrams={diagrams} 
          activeDiagramId={activeDiagramId} 
          onSelectDiagram={(id) => { setActiveDiagramId(id); setCurrentViewId(null); setViewStack([]); setSelectedNodeIds(new Set()); setSelectedLinkIds(new Set()); setSelectedPhaseId(null); setSelectedRoleId(null); setIsObjectListMode(false); }} 
          onDoubleClickDiagram={(id) => { setActiveDiagramId(id); setIsSidebarOpen(true); setSelectedNodeIds(new Set()); setSelectedLinkIds(new Set()); setSelectedPhaseId(null); setSelectedRoleId(null); setIsObjectListMode(false); }}
          onReorderDiagrams={reorderDiagrams} onContextMenu={(e, t, id) => handleContextMenu(e, t, id)} onUpdateDiagram={updateDiagramById} 
        />
        
        <Canvas 
          mapName={activeDiagram.NAME}
          nodes={activeDiagram.NODES} links={activeDiagram.LINKS} roles={activeDiagram.ROLES} phases={visiblePhases} phaseHeight={activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT} paperSize={activeDiagram.PAPER_SIZE || DEFAULT_PAPER_SIZE} hideProcessIds={activeDiagram.HIDE_PROCESS_IDS}
          viewStack={viewStack} currentViewId={currentViewId} toolMode={toolMode} selectedNodeIds={selectedNodeIds} selectedLinkIds={selectedLinkIds} 
          onNodesMove={moveNodes} onNodeResize={resizeNode} onRoleResize={handleRoleResize} onRoleReorder={reorderRoles} onPhaseResize={handlePhaseResize} onPhaseHeightChange={handlePhaseHeightChange} onPaperSizeChange={handlePaperSizeChange}
          onAddLink={addLink} onUpdateLink={updateLink} onUpdateNode={updateNode} onSelectionChange={(n, l) => { 
              setSelectedNodeIds(new Set(n)); 
              setSelectedLinkIds(new Set(l)); 
              
              // Filter out roles if any are passed in the generic selection array (handled by Canvas)
              const clickedRoles = activeDiagram.ROLES.filter(r => n.includes(r.ID));
              if (clickedRoles.length > 0) { 
                  setSelectedRoleId(clickedRoles[0].ID); 
                  setSelectedNodeIds(new Set()); 
              } else {
                  setSelectedRoleId(null);
              }

              if (n.length > 0 || l.length > 0 || clickedRoles.length > 0) {
                  setIsObjectListMode(false);
                  // Sidebar no longer opens on single click selection
                  // setIsSidebarOpen(true); 
              } else if (n.length === 0 && l.length === 0 && clickedRoles.length === 0 && !isObjectListMode) {
                   if (selectedPhaseId) setSelectedPhaseId(null); 
                   setIsSidebarOpen(false); 
              }
          }} 
          onNavigate={handleNavigate} onContextMenu={e => setContextMenu(e)} onBackgroundClick={(e, x, y) => handleCanvasClick(e, x, y)} 
          onDoubleClickHandler={(t, id) => {
              if (t === 'MAP') { setSelectedNodeIds(new Set()); setSelectedLinkIds(new Set()); setSelectedPhaseId(null); setSelectedRoleId(null); setIsSidebarOpen(true); setIsObjectListMode(false); } 
              else if (t === 'NODE' && id) { setSelectedNodeIds(new Set([id])); setSelectedRoleId(null); setIsSidebarOpen(true); setIsObjectListMode(false); }
              else if (t === 'LINK' && id) { setSelectedLinkIds(new Set([id])); setSelectedRoleId(null); setIsSidebarOpen(true); setIsObjectListMode(false); }
              else if (t === 'ROLE' && id) { setSelectedRoleId(id); setSelectedNodeIds(new Set()); setIsSidebarOpen(true); setIsObjectListMode(false); }
              else if (t === 'PHASE' && id) { setSelectedPhaseId(id); setSelectedNodeIds(new Set()); setSelectedLinkIds(new Set()); setSelectedRoleId(null); setIsSidebarOpen(true); setIsObjectListMode(false); }
          }} 
          onDropNode={handleDropNode}
          showPhaseSeparators={activeDiagram.SHOW_PHASE_SEPARATORS}
        />
        
        <SidebarRight 
            selectedNode={selectedNodeIds.size === 1 ? activeDiagram.NODES.find(n => n.ID === Array.from(selectedNodeIds)[0]) || null : null} 
            selectedLink={selectedLinkIds.size === 1 ? activeDiagram.LINKS.find(l => l.ID === Array.from(selectedLinkIds)[0]) || null : null}
            selectedPhase={selectedPhaseId ? activeDiagram.PHASES?.find(p => p.ID === selectedPhaseId) || null : null}
            selectedRole={selectedRoleId ? activeDiagram.ROLES.find(r => r.ID === selectedRoleId) || null : null}
            activeDiagram={activeDiagram} isOpen={isSidebarOpen} onClose={() => { setIsSidebarOpen(false); setIsObjectListMode(false); }} 
            onUpdateNode={updateNode} onUpdateLink={updateLink} onUpdatePhase={updatePhase} onUpdateRole={updateRole} onUpdateDiagram={updateDiagram} 
            onDelete={() => { 
                if (selectedNodeIds.size > 0) selectedNodeIds.forEach(id => deleteNode(id)); 
                else if (selectedLinkIds.size > 0) selectedLinkIds.forEach(id => deleteLink(id)); 
                else if (selectedPhaseId) { deletePhase(selectedPhaseId); setSelectedPhaseId(null); }
                else if (selectedRoleId) { deleteRole(selectedRoleId); setSelectedRoleId(null); }
                else if (selectedNodeIds.size === 0 && selectedLinkIds.size === 0 && !selectedPhaseId && !selectedRoleId) { if (confirm('Delete Map?')) deleteDiagram(activeDiagramId); }
            }}
            isObjectListMode={isObjectListMode}
            allProjectNodes={allProjectNodes}
        />
      </div>

      {contextMenu.visible && <ContextMenu x={contextMenu.x} y={contextMenu.y} items={getContextMenuOptions()} onClose={() => setContextMenu({ ...contextMenu, visible: false })} />}

      <ProjectFormModal title="Project Info" isOpen={isProjectFormOpen} onClose={() => setIsProjectFormOpen(false)} onSave={projectInfo ? handleUpdateProject : handleCreateProject} initialData={projectInfo} />
      <ProjectListModal isOpen={isProjectListOpen} onClose={() => setIsProjectListOpen(false)} projects={projectList} onSelect={handleLoadProjectDetail} isLoading={isProjectListLoading} loadingProjectId={loadingProjectId} error={projectListError} onRetry={handleLoadProjectList} />
      <AuthModal initialMode={authModal.mode} isOpen={authModal.isOpen} onClose={() => setAuthModal({ ...authModal, isOpen: false })} onLogin={handleLogin} onSignup={handleSignup} onOAuthLogin={handleOAuthLogin} canClose={Boolean(user)} />
      
      <UserEditModal isOpen={userEditModalOpen} onClose={() => setUserEditModalOpen(false)} user={user} onSave={handleSaveUserInfo} />
      <ColorPickerModal isOpen={colorPickerState.isOpen} onClose={() => setColorPickerState({ ...colorPickerState, isOpen: false })} initialColor={colorPickerState.initialColor} title={colorPickerState.title} onSelect={colorPickerState.onApply} />

      {isMapActorModalOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9000]">
              <div className="bg-white rounded-lg w-[600px] h-[500px] flex flex-col p-4">
                  <h3 className="text-lg font-bold mb-4">Select Actors for New Map</h3>
                  <div className="flex-1 overflow-y-auto border p-2 mb-4">
                      {renderGlobalRoleTree(buildTreeFromMap(masterRoles).tree, newMapSelectedRoles, (name) => { const n = new Set(newMapSelectedRoles); if(n.has(name)) n.delete(name); else n.add(name); setNewMapSelectedRoles(n); })}
                  </div>
                  <div className="flex justify-end space-x-2">
                      <button onClick={() => setIsMapActorModalOpen(false)} className="px-4 py-2 text-gray-600 border rounded">Cancel</button>
                      <button onClick={() => createDiagramWithActors(newMapSelectedRoles)} className="px-4 py-2 bg-blue-600 text-white rounded">Create Map</button>
                  </div>
              </div>
          </div>
      )}

      {isActorManagerOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9000]">
               <div className="bg-white rounded-lg w-[600px] h-[600px] flex flex-col p-4">
                  <div className="flex justify-between items-center mb-4">
                       <h3 className="text-lg font-bold">Manage Actors (Master List)</h3>
                       <button onClick={() => setIsActorManagerOpen(false)}><X size={20} /></button>
                  </div>
                  {renderCurrentMapRoleManager()}
               </div>
          </div>
      )}

       {isPhaseManagerOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9000]">
               <div className="bg-white rounded-lg w-[400px] flex flex-col p-4 shadow-xl">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold">Manage Phases {currentViewId ? '(Group)' : '(Root)'}</h3>
                        <div className="flex items-center">
                            <input 
                                type="checkbox" 
                                id="showSeparators" 
                                checked={activeDiagram.SHOW_PHASE_SEPARATORS || false} 
                                onChange={(e) => updateDiagram({ SHOW_PHASE_SEPARATORS: e.target.checked })}
                                className="rounded text-blue-600 focus:ring-blue-500 mr-2"
                            />
                            <label htmlFor="showSeparators" className="text-sm font-medium text-gray-700">Separators</label>
                        </div>
                    </div>
                    <div className="flex space-x-2 mb-4">
                        <input type="text" placeholder="New Phase Name" className="flex-1 border rounded px-2 py-1" value={newPhaseName} onChange={(e) => setNewPhaseName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !isImeComposing(e) && addPhase(newPhaseName)} />
                        <button type="button" aria-label="Add phase" onClick={() => addPhase(newPhaseName)} className="bg-blue-600 text-white px-3 rounded text-sm font-bold"><Plus size={16}/></button>
                    </div>
                    <div className="max-h-[300px] overflow-y-auto space-y-1" role="list" aria-label="Phase order">
                        {visiblePhases.map((phase, phaseIndex) => (
                            <div
                                key={phase.ID}
                                role="listitem"
                                aria-label={`Phase ${phase.NAME}`}
                                className={`flex items-center justify-between p-2 bg-gray-50 rounded border border-gray-100 group transition-opacity ${draggedPhaseId === phase.ID ? 'opacity-50' : ''}`}
                                onDragOver={(event) => event.preventDefault()}
                                onDrop={(event) => {
                                    event.preventDefault();
                                    reorderPhases(event.dataTransfer.getData('text/plain'), phase.ID);
                                    setDraggedPhaseId(null);
                                }}
                            >
                                <button
                                    type="button"
                                    draggable
                                    className="mr-1 cursor-grab rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700 active:cursor-grabbing"
                                    title={`Reorder phase ${phase.NAME}`}
                                    aria-label={`Reorder phase ${phase.NAME}`}
                                    onDragStart={(event) => {
                                        event.dataTransfer.effectAllowed = 'move';
                                        event.dataTransfer.setData('text/plain', phase.ID);
                                        setDraggedPhaseId(phase.ID);
                                    }}
                                    onDragEnd={() => setDraggedPhaseId(null)}
                                    onKeyDown={(event) => {
                                        if (!event.altKey) return;
                                        const targetIndex = event.key === 'ArrowUp' ? phaseIndex - 1 : event.key === 'ArrowDown' ? phaseIndex + 1 : -1;
                                        if (targetIndex < 0 || targetIndex >= visiblePhases.length) return;
                                        event.preventDefault();
                                        reorderPhases(phase.ID, visiblePhases[targetIndex].ID);
                                    }}
                                >
                                    <GripVertical size={14}/>
                                </button>
                                {editingPhaseId === phase.ID ? (
                                    <div className="flex items-center flex-1 space-x-1">
                                        <input autoFocus type="text" className="border rounded px-1 text-sm w-full" value={editingPhaseName} onChange={(e) => setEditingPhaseName(e.target.value)} onKeyDown={(e) => { if(e.key === 'Enter' && !isImeComposing(e)) { updatePhase(phase.ID, { NAME: editingPhaseName }); setEditingPhaseId(null); } }} />
                                        <button onClick={() => { updatePhase(phase.ID, { NAME: editingPhaseName }); setEditingPhaseId(null); }} className="text-green-600 p-0.5"><Check size={14}/></button>
                                    </div>
                                ) : (
                                    <>
                                    <span className="text-sm font-medium">{phase.NAME}</span>
                                    <div className="flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                         <button onClick={() => { setEditingPhaseId(phase.ID); setEditingPhaseName(phase.NAME); }} className="text-gray-500 hover:text-blue-600 p-1"><Edit2 size={12}/></button>
                                         <button onClick={() => deletePhase(phase.ID)} className="text-gray-500 hover:text-red-600 p-1"><Trash size={12}/></button>
                                    </div>
                                    </>
                                )}
                            </div>
                        ))}
                        {visiblePhases.length === 0 && <p className="text-xs text-gray-400 text-center italic">No phases added for this view.</p>}
                    </div>
                    <button onClick={() => setIsPhaseManagerOpen(false)} className="mt-4 text-gray-600 text-sm hover:underline self-center">Close</button>
               </div>
          </div>
       )}

    </div>
  );
}
