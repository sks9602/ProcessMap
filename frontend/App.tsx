
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  NodeData, LinkData, DiagramData, NodeType, ToolMode, 
  LinkType, ContextMenuState, LineStyle, ArrowShape, Role, Phase, ProjectInfo, User, Coordinates,
  ProcessMapLock, ProjectMember, ProjectMembershipApplication, ProjectRole
} from './types';
import { COLORS, DEFAULT_NEW_LINK, MOCK_INITIAL_DATA, DEFAULT_NODE_SIZE, DEFAULT_PHASE_HEIGHT, DEFAULT_PROJECT_INFO } from './constants';
import { Toolbar } from './components/Toolbar';
import { SidebarLeft } from './components/SidebarLeft';
import { SidebarRight } from './components/SidebarRight';
import { Canvas } from './components/Canvas';
import { ContextMenu } from './components/ContextMenu';
import { ProjectFormModal, ProjectListModal } from './components/ProjectModals';
import { AuthModal } from './components/AuthModal';
import { UserEditModal, ColorPickerModal } from './components/Modals';
import { CollaborationControls } from './components/CollaborationControls';
import { X, ChevronDown, ChevronRight, Plus, Trash, GripVertical, CornerDownRight, Edit2, CheckSquare, Square as SquareIcon, Check, Users, Download, Palette, CheckCircle2, AlertCircle } from 'lucide-react';
import { getAbsoluteAnchor, getLinkPathInfo, generatePathWithJumps } from './utils/geometry';
import { DEFAULT_PAPER_SIZE, getPaperDimensions } from './paperSizes';
import { authApi, projectApi, dataApi, collaborationApi, getAccessToken, getApiErrorMessage, setAccessToken } from './api';
import { createProjectRealtimeClient, type ProjectRealtimeClient, type ProjectRealtimeEvent, type RealtimeStatus } from './realtime';
import { forgetOwnedMapLock, getClientInstanceId, reconcileStoredLockOwnership, rememberOwnedMapLock } from './clientInstance';
import {
  distributeSegmentsEvenly,
  fitBoundedSegments,
  getLeafRolesInDisplayOrder,
  getRoleHeaderWidth,
  resizeBoundedSegments,
  segmentsFillAvailableSize,
} from './utils/layoutResize';
import { getProcessMapUpdateNotice, replaceRefreshedProcessMap } from './utils/processMapRefresh';
import { serializeSvgForExport } from './utils/svgExport';
import { buildObjectLibraryItems, diagramContainsObject } from './utils/objectLibrary';
import { applySharedMapNameStyle, getMapNameContentOffset, getMapNameStyle } from './utils/mapNameStyle';
import { generateId } from './utils/id';

const PHASE_HEADER_SEGMENT_ID = '__PHASE_HEADER__';

type ObjectColorMemory = Pick<NodeData,
  'BACKGROUND_COLOR' | 'BORDER_COLOR' | 'TEXT_COLOR'
  | 'PROCESS_ID_FILL_COLOR' | 'PROCESS_ID_TEXT_COLOR'
  | 'NAME_FILL_COLOR' | 'NAME_TEXT_COLOR'
>;

/** Removes persisted audit timestamps when an Object becomes a newly created copy. */
function withoutNodeAuditTimestamps(node: NodeData): NodeData {
  return Object.fromEntries(
    Object.entries(node).filter(([key]) => key !== 'CREATED_AT' && key !== 'UPDATED_AT'),
  ) as NodeData;
}

/** Removes a complete Object selection and every connector attached to that selection. */
function removeNodesById(diagram: DiagramData, nodeIds: Iterable<string>): Pick<DiagramData, 'NODES' | 'LINKS'> {
  const deletedNodeIds = new Set(nodeIds);
  return {
    NODES: diagram.NODES.filter(node => !deletedNodeIds.has(node.ID)),
    LINKS: diagram.LINKS.filter(link => !deletedNodeIds.has(link.SOURCE_ID) && !deletedNodeIds.has(link.TARGET_ID)),
  };
}

/** Returns roles with every rendered leaf lane evenly filling the available paper height. */
function distributeRoleHeights(roles: Role[], availableHeight: number): Role[] {
  const leafRoles = getLeafRolesInDisplayOrder(roles);
  const heights = distributeSegmentsEvenly(
    leafRoles.map(role => ({ id: role.ID, size: role.HEIGHT, minimum: 50 })),
    availableHeight,
  );
  return roles.map(role => {
    const height = heights.get(role.ID);
    return height === undefined ? role : { ...role, HEIGHT: height, SIZE_ADJUSTED: false };
  });
}

/** Returns phases with one sibling group evenly filling the available paper width. */
function distributePhaseWidths(phases: Phase[], siblingIds: Set<string>, availableWidth: number): Phase[] {
  const siblings = phases.filter(phase => siblingIds.has(phase.ID));
  const widths = distributeSegmentsEvenly(
    siblings.map(phase => ({ id: phase.ID, size: phase.WIDTH, minimum: 50 })),
    availableWidth,
  );
  return phases.map(phase => {
    const width = widths.get(phase.ID);
    return width === undefined ? phase : { ...phase, WIDTH: width, SIZE_ADJUSTED: false };
  });
}

/** Applies full-paper sizing to initial diagram segments that have never been manually adjusted. */
function normalizeAutomaticLayout(diagram: DiagramData): DiagramData {
  const paper = getPaperDimensions(diagram.PAPER_SIZE);
  const availableWidth = paper.width - getRoleHeaderWidth(diagram.ROLES);
  let normalizedPhases = diagram.PHASES || [];
  const phaseParentIds = new Set(normalizedPhases.map(phase => phase.PARENT_ID ?? null));

  phaseParentIds.forEach(parentId => {
    const siblings = normalizedPhases
      .filter(phase => (phase.PARENT_ID ?? null) === parentId)
      .sort((left, right) => left.ORDER - right.ORDER);
    const segments = siblings.map(phase => ({ id: phase.ID, size: phase.WIDTH, minimum: 50 }));
    if (!siblings.some(phase => phase.SIZE_ADJUSTED === true) && !segmentsFillAvailableSize(segments, availableWidth)) {
      normalizedPhases = distributePhaseWidths(normalizedPhases, new Set(siblings.map(phase => phase.ID)), availableWidth);
    }
  });

  const rootPhases = normalizedPhases.filter(phase => (phase.PARENT_ID ?? null) === null);
  const availableHeight = paper.height
    - getMapNameContentOffset(diagram.MAP_NAME_STYLE)
    - (rootPhases.length > 0 ? (diagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT) : 0);
  const leafRoles = getLeafRolesInDisplayOrder(diagram.ROLES);
  const roleSegments = leafRoles.map(role => ({ id: role.ID, size: role.HEIGHT, minimum: 50 }));
  const normalizedRoles = !leafRoles.some(role => role.SIZE_ADJUSTED === true)
    && !segmentsFillAvailableSize(roleSegments, availableHeight)
      ? distributeRoleHeights(diagram.ROLES, availableHeight)
      : diagram.ROLES;

  return { ...diagram, ROLES: normalizedRoles, PHASES: normalizedPhases };
}

const INITIAL_DIAGRAM = normalizeAutomaticLayout(MOCK_INITIAL_DATA);

interface ToastState {
  message: string;
  type: 'success' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

/** Serializes the server-persisted workspace fields for unsaved-change comparison. */
function serializeWorkspace(projectInfo: ProjectInfo | null, diagrams: DiagramData[]): string {
  return JSON.stringify({ projectInfo, diagrams });
}

interface WorkspaceSnapshotData {
  projectInfo: ProjectInfo | null;
  diagrams: DiagramData[];
}

/** Safely transforms only the server-confirmed portion of a persisted workspace snapshot. */
function updateWorkspaceSnapshot(
  snapshot: string,
  transform: (saved: WorkspaceSnapshotData) => WorkspaceSnapshotData,
): string {
  try {
    const saved = JSON.parse(snapshot) as WorkspaceSnapshotData;
    if (!Array.isArray(saved.diagrams)) return snapshot;
    const updated = transform(saved);
    return serializeWorkspace(updated.projectInfo, updated.diagrams);
  } catch {
    return snapshot;
  }
}

/** Reorders saved diagrams without marking unsaved diagram contents as persisted. */
function reorderSavedDiagrams(saved: DiagramData[], orderedIds: string[]): DiagramData[] {
  const byId = new Map(saved.map(diagram => [diagram.ID, diagram]));
  return orderedIds.flatMap(id => {
    const diagram = byId.get(id);
    return diagram ? [diagram] : [];
  });
}

/** Preserves the one-time lock token when a holder-only refresh describes the same owned lease. */
export function mergeRefreshedMapLock(previous: ProcessMapLock | null, refreshed: ProcessMapLock | null): ProcessMapLock | null {
  if (!previous || !refreshed || refreshed.lockToken) return refreshed;
  const sameLease = previous.projectId === refreshed.projectId
    && previous.mapId === refreshed.mapId
    && previous.clientInstanceId === refreshed.clientInstanceId
    && previous.holder.id === refreshed.holder.id;
  return sameLease ? { ...refreshed, lockToken: previous.lockToken } : refreshed;
}

const INITIAL_WORKSPACE_SNAPSHOT = serializeWorkspace(DEFAULT_PROJECT_INFO, [INITIAL_DIAGRAM]);

/** Starts a browser download for an in-memory file and releases its object URL. */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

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
  const [authModal, setAuthModal] = useState<{ isOpen: boolean, mode: 'LOGIN' | 'SIGNUP' }>({ isOpen: false, mode: 'LOGIN' });
  const [isAuthBootstrapping, setIsAuthBootstrapping] = useState(true);

  const [diagrams, setDiagrams] = useState<DiagramData[]>([INITIAL_DIAGRAM]);
  const [activeDiagramId, setActiveDiagramId] = useState<string>(MOCK_INITIAL_DATA.ID);
  
  const [projectInfo, setProjectInfo] = useState<ProjectInfo | null>(DEFAULT_PROJECT_INFO);
  const [lastSavedSnapshot, setLastSavedSnapshot] = useState(INITIAL_WORKSPACE_SNAPSHOT);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isProjectFormOpen, setIsProjectFormOpen] = useState(false);
  const [projectFormMode, setProjectFormMode] = useState<'CREATE' | 'EDIT'>('EDIT');
  const [isProjectListOpen, setIsProjectListOpen] = useState(false);
  const [projectList, setProjectList] = useState<ProjectInfo[]>([]);
  const [isProjectListLoading, setIsProjectListLoading] = useState(false);
  const [loadingProjectId, setLoadingProjectId] = useState<string | null>(null);
  const [projectListError, setProjectListError] = useState<string | null>(null);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [membershipApplications, setMembershipApplications] = useState<ProjectMembershipApplication[]>([]);
  const [isParticipantManagerOpen, setIsParticipantManagerOpen] = useState(false);
  const [mapLocks, setMapLocks] = useState<Record<string, ProcessMapLock>>({});
  const [staleMapIds, setStaleMapIds] = useState<Set<string>>(new Set());
  const [refreshingMapIds, setRefreshingMapIds] = useState<Set<string>>(new Set());
  const [collaborationBusy, setCollaborationBusy] = useState(false);
  const [collaborationError, setCollaborationError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('DISCONNECTED');
  const [, setWorkspaceVersion] = useState(0);
  const [mapVersions, setMapVersions] = useState<Record<string, number>>({});
  const [clientSessionId] = useState(getClientInstanceId);
  const realtimeClientRef = React.useRef<ProjectRealtimeClient | null>(null);
  const lastPublishedDiagramRef = React.useRef('');
  
  const activeDiagramIndex = diagrams.findIndex(d => d.ID === activeDiagramId);
  const activeDiagram = activeDiagramIndex >= 0 ? diagrams[activeDiagramIndex] : (diagrams.length > 0 ? diagrams[0] : null);
  const activeMapLock = activeDiagram ? mapLocks[activeDiagram.ID] ?? null : null;
  const processMapIdSignature = diagrams.map(diagram => diagram.ID).join('\u001f');

  /** Updates the cached lock state for exactly one Process Map page. */
  const updateMapLock = useCallback((mapId: string, value: React.SetStateAction<ProcessMapLock | null>) => {
    setMapLocks(current => {
      const previous = current[mapId] ?? null;
      const next = typeof value === 'function'
        ? (value as (lock: ProcessMapLock | null) => ProcessMapLock | null)(previous)
        : value;
      if (!next) {
        if (!(mapId in current)) return current;
        const updated = { ...current };
        delete updated[mapId];
        return updated;
      }
      return { ...current, [mapId]: next };
    });
  }, []);
  const projectRole: ProjectRole = projectInfo?.myRole || 'OWNER';
  const collaborationEnabled = Boolean(projectInfo?.id && projectInfo.myRole);
  const ownsActiveMapLock = Boolean(
      activeMapLock
      && user?.id
      && activeMapLock.holder.id === user.id
      && activeMapLock.clientInstanceId === clientSessionId
      && activeMapLock.mapId === activeDiagram?.ID
      && activeMapLock.lockToken,
  );
  const ownedMapLocks = useMemo(() => Object.values(mapLocks).filter(lock =>
    Boolean(user?.id && lock.holder.id === user.id && lock.clientInstanceId === clientSessionId && lock.lockToken),
  ), [clientSessionId, mapLocks, user?.id]);
  const isMapReadOnly = collaborationEnabled && (
      projectRole === 'VIEWER' || !ownsActiveMapLock || realtimeStatus !== 'CONNECTED'
  );

  /** Persists newly issued or renewed lock proof for refresh recovery in this browser tab. */
  useEffect(() => {
    if (activeMapLock?.lockToken && ownsActiveMapLock) rememberOwnedMapLock(activeMapLock);
  }, [activeMapLock, ownsActiveMapLock]);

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
  const [lastSelectedObjectColors, setLastSelectedObjectColors] = useState<ObjectColorMemory | null>(null);

  /** Remembers the most recently selected object's visible colors for subsequent object and line creation. */
  useEffect(() => {
    if (!activeDiagram || selectedNodeIds.size === 0) return;
    const selectedNode = activeDiagram.NODES.find(node => selectedNodeIds.has(node.ID));
    if (!selectedNode) return;

    const fillColor = selectedNode.NAME_FILL_COLOR ?? selectedNode.BACKGROUND_COLOR ?? '#ffffff';
    const strokeColor = selectedNode.BORDER_COLOR ?? COLORS.nodeBorder;
    const textColor = selectedNode.NAME_TEXT_COLOR ?? selectedNode.TEXT_COLOR ?? '#1f2937';
    setDefaultFillColor(fillColor);
    setDefaultStrokeColor(strokeColor);
    setDefaultTextColor(textColor);
    setLastSelectedObjectColors({
      BACKGROUND_COLOR: fillColor,
      BORDER_COLOR: strokeColor,
      TEXT_COLOR: textColor,
      PROCESS_ID_FILL_COLOR: selectedNode.PROCESS_ID_FILL_COLOR,
      PROCESS_ID_TEXT_COLOR: selectedNode.PROCESS_ID_TEXT_COLOR,
      NAME_FILL_COLOR: selectedNode.NAME_FILL_COLOR ?? fillColor,
      NAME_TEXT_COLOR: selectedNode.NAME_TEXT_COLOR ?? textColor,
    });
  }, [activeDiagram, selectedNodeIds]);
  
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

  const currentWorkspaceSnapshot = useMemo(() => serializeWorkspace(projectInfo, diagrams), [projectInfo, diagrams]);
  const hasUnsavedChanges = currentWorkspaceSnapshot !== lastSavedSnapshot && (!collaborationEnabled || ownsActiveMapLock);

  /** Displays one transient status message in the lower-right toast region. */
  const showToast = useCallback((message: string, type: ToastState['type'], action?: Pick<ToastState, 'actionLabel' | 'onAction'>) => {
      setToast({ message, type, ...action });
  }, []);

  /** Reloads exactly one changed Process Map and clears all refresh indicators for that page. */
  const refreshProcessMap = useCallback(async (mapId: string) => {
    if (!projectInfo?.id) return;
    setRefreshingMapIds(current => new Set(current).add(mapId));
    try {
      const refreshed = await dataApi.loadMap(projectInfo.id, mapId);
      const normalized = normalizeAutomaticLayout(refreshed.diagram);
      setDiagrams(current => replaceRefreshedProcessMap(current, normalized));
      setMapVersions(current => ({ ...current, [mapId]: refreshed.version ?? current[mapId] ?? 0 }));
      setLastSavedSnapshot(previous => updateWorkspaceSnapshot(previous, saved => ({
        ...saved,
        diagrams: saved.diagrams.map(diagram => diagram.ID === mapId ? normalized : diagram),
      })));
      setStaleMapIds(current => {
        const updated = new Set(current);
        updated.delete(mapId);
        return updated;
      });
      showToast(`${normalized.NAME} 페이지를 최신 상태로 다시 불러왔습니다.`, 'success');
    } catch (error) {
      showToast(getApiErrorMessage(error, '변경된 Process Map을 다시 불러오지 못했습니다.'), 'error');
    } finally {
      setRefreshingMapIds(current => {
        const updated = new Set(current);
        updated.delete(mapId);
        return updated;
      });
    }
  }, [projectInfo?.id, showToast]);

  /** Returns the application to the login gateway when realtime authentication cannot be renewed. */
  const handleAuthenticationExpired = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setMapLocks({});
    setRealtimeStatus('DISCONNECTED');
    setAuthModal({ isOpen: true, mode: 'LOGIN' });
    showToast('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.', 'warning');
  }, [showToast]);

  /** Restores the authenticated user before deciding whether to show the login gateway. */
  useEffect(() => {
    let current = true;
    authApi.me()
      .then(async currentUser => {
        if (!current) return;
        setUser(currentUser);
        setAuthModal(previous => ({ ...previous, isOpen: false }));
        await restoreAuthenticatedProject();
      })
      .catch(() => {
        if (current) setAuthModal({ isOpen: true, mode: 'LOGIN' });
      })
      .finally(() => {
        if (current) setIsAuthBootstrapping(false);
      });
    return () => { current = false; };
  }, []);

  /** Loads current project participants and owner-visible membership applications. */
  const refreshCollaboration = useCallback(async () => {
    if (!projectInfo?.id || !collaborationEnabled) return;
    setCollaborationBusy(true);
    setCollaborationError(null);
    try {
      const [members, applications] = await Promise.all([
        collaborationApi.getMembers(projectInfo.id),
        projectRole === 'OWNER' ? collaborationApi.getMembershipApplications(projectInfo.id) : Promise.resolve([]),
      ]);
      setProjectMembers(members);
      setMembershipApplications(applications.filter(application => application.status === 'PENDING'));
    } catch (error) {
      setCollaborationError(getApiErrorMessage(error, '협업 정보를 불러오지 못했습니다.'));
    } finally {
      setCollaborationBusy(false);
    }
  }, [collaborationEnabled, projectInfo?.id, projectRole]);

  /** Applies lock, membership, and save notifications received from the project STOMP room. */
  const handleRealtimeEvent = useCallback((event: ProjectRealtimeEvent) => {
    if (event.projectId !== projectInfo?.id) return;
    if (event.version !== undefined) setWorkspaceVersion(current => Math.max(current, event.version || 0));
    if (event.mapId && ['PROCESS_MAP_LOCK_RELEASED', 'PROCESS_MAP_LOCK_EXPIRED', 'PROCESS_MAP_LOCK_FORCE_RELEASED'].includes(event.type)) {
      if (projectInfo?.id) forgetOwnedMapLock(projectInfo.id, event.mapId);
      updateMapLock(event.mapId, null);
    } else if (event.mapId && event.type === 'PROCESS_MAP_LOCK_ACQUIRED' && projectInfo?.id) {
      collaborationApi.getMapLock(projectInfo.id, event.mapId)
        .then(lock => updateMapLock(event.mapId!, previous => mergeRefreshedMapLock(previous, lock)))
        .catch(() => undefined);
    }
    if (['PARTICIPANT_JOINED', 'PARTICIPANT_ROLE_CHANGED', 'PARTICIPANT_REMOVED', 'SHARE_CODE_CREATED', 'SHARE_CODE_REVOKED'].includes(event.type)) {
      void refreshCollaboration();
    }
    const updateNotice = getProcessMapUpdateNotice(event, clientSessionId, diagrams);
    if (updateNotice) {
        setStaleMapIds(current => new Set(current).add(updateNotice.mapId));
        showToast(`다른 세션에서 '${updateNotice.mapName}' 페이지를 저장했습니다. 변경사항을 다시 불러올까요?`, 'warning', {
          actionLabel: '다시 불러오기',
          onAction: () => void refreshProcessMap(updateNotice.mapId),
        });
    }
    if (event.type === 'PROCESS_MAP_CHANGED' && event.mapId === activeDiagram?.ID && !ownsActiveMapLock) {
      const payload = event.payload as { diagram?: DiagramData; clientInstanceId?: string; clientSessionId?: string } | undefined;
      if (payload?.diagram && (payload.clientInstanceId ?? payload.clientSessionId) !== clientSessionId) {
        setDiagrams(current => current.map(diagram => diagram.ID === payload.diagram?.ID ? payload.diagram : diagram));
      }
    }
  }, [activeDiagram?.ID, clientSessionId, diagrams, ownsActiveMapLock, projectInfo?.id, refreshCollaboration, refreshProcessMap, showToast, updateMapLock]);

  const realtimeEventHandlerRef = React.useRef(handleRealtimeEvent);
  useEffect(() => {
    realtimeEventHandlerRef.current = handleRealtimeEvent;
  }, [handleRealtimeEvent]);

  /** Connects the authenticated project to its STOMP event room and stops it on project changes. */
  useEffect(() => {
    if (isAuthBootstrapping || !user || !projectInfo?.id || !collaborationEnabled) {
      setRealtimeStatus('DISCONNECTED');
      return;
    }
    const client = createProjectRealtimeClient({
      projectId: projectInfo.id,
      getAccessToken,
      refreshAccessToken: authApi.refresh,
      onAuthenticationExpired: handleAuthenticationExpired,
      onEvent: event => realtimeEventHandlerRef.current(event),
      onStatusChange: setRealtimeStatus,
    });
    realtimeClientRef.current = client;
    client.activate();
    return () => {
      realtimeClientRef.current = null;
      client.deactivate();
    };
  }, [collaborationEnabled, handleAuthenticationExpired, isAuthBootstrapping, projectInfo?.id, user]);

  /** Debounces owned-map edits into the project STOMP room for live read-only viewers. */
  useEffect(() => {
    if (!projectInfo?.id || !activeDiagram || !ownsActiveMapLock || realtimeStatus !== 'CONNECTED') return;
    const serializedDiagram = JSON.stringify(activeDiagram);
    if (lastPublishedDiagramRef.current === serializedDiagram) return;
    const timerId = window.setTimeout(() => {
      realtimeClientRef.current?.publish(
        `/app/projects/${projectInfo.id}/process-maps/${activeDiagram.ID}/changes`,
        {
          eventId: `${clientSessionId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          baseVersion: mapVersions[activeDiagram.ID] ?? 0,
          clientInstanceId: clientSessionId,
          lockToken: activeMapLock?.lockToken,
          diagram: activeDiagram,
        },
      );
      lastPublishedDiagramRef.current = serializedDiagram;
    }, 500);
    return () => window.clearTimeout(timerId);
  }, [activeDiagram, activeMapLock?.lockToken, clientSessionId, mapVersions, ownsActiveMapLock, projectInfo?.id, realtimeStatus]);

  /** Loads every page's current Lock holder so Process Overview remains project-wide accurate. */
  useEffect(() => {
    if (isAuthBootstrapping || !projectInfo?.id || !collaborationEnabled || !processMapIdSignature) return;
    let current = true;
    const projectId = projectInfo.id;
    const mapIds = processMapIdSignature.split('\u001f');
    setMapLocks(existing => Object.fromEntries(Object.entries(existing).filter(([mapId]) => mapIds.includes(mapId))));
    Promise.allSettled(mapIds.map(async mapId => ({ mapId, lock: await collaborationApi.getMapLock(projectId, mapId) })))
      .then(results => {
        if (!current) return;
        results.forEach(result => {
          if (result.status === 'fulfilled') {
            const { mapId, lock } = result.value;
            updateMapLock(mapId, previous => mergeRefreshedMapLock(previous, lock));
          }
        });
        const failed = results.find(result => result.status === 'rejected');
        if (failed?.status === 'rejected') {
          setCollaborationError(getApiErrorMessage(failed.reason, '일부 Process Map Lock 상태를 확인하지 못했습니다.'));
        }
      });
    return () => { current = false; };
  }, [collaborationEnabled, isAuthBootstrapping, processMapIdSignature, projectInfo?.id, updateMapLock]);

  /** Restores membership and map-lock state independently of the realtime room connection. */
  useEffect(() => {
    if (isAuthBootstrapping || !projectInfo?.id || !activeDiagram?.ID || !collaborationEnabled || !user?.id) return;
    let current = true;
    void refreshCollaboration();
    collaborationApi.getMapLock(projectInfo.id, activeDiagram.ID)
      .then(async lock => {
        if (!current || !user?.id) return;
        let restored = reconcileStoredLockOwnership(
          lock,
          projectInfo.id!,
          activeDiagram.ID,
          user.id,
          clientSessionId,
        );
        if (restored && !restored.lockToken && restored.holder.id === user.id) {
          try {
            restored = await collaborationApi.acquireMapLock(projectInfo.id!, activeDiagram.ID, clientSessionId);
          } catch (error) {
            if (current) {
              updateMapLock(activeDiagram.ID, restored);
              setCollaborationError(getApiErrorMessage(error, '새로고침 후 Process Map Lock을 복원하지 못했습니다.'));
            }
            return;
          }
        }
        if (!current) return;
        updateMapLock(activeDiagram.ID, previous => mergeRefreshedMapLock(previous, restored));
      })
      .catch(error => { if (current) setCollaborationError(getApiErrorMessage(error, 'Process Map 잠금 상태를 확인하지 못했습니다.')); });
    return () => { current = false; };
  }, [activeDiagram?.ID, clientSessionId, collaborationEnabled, isAuthBootstrapping, projectInfo?.id, refreshCollaboration, updateMapLock, user?.id]);

  /** Renews every explicitly acquired Process Map lease independently of page selection. */
  useEffect(() => {
    if (!projectInfo?.id || ownedMapLocks.length === 0) return;
    const timerId = window.setInterval(() => {
      ownedMapLocks.forEach(ownedLock => {
        collaborationApi.renewMapLock(projectInfo.id!, ownedLock.mapId, clientSessionId, ownedLock.lockToken)
          .then(lock => updateMapLock(ownedLock.mapId, lock))
          .catch(error => {
            updateMapLock(ownedLock.mapId, null);
            setCollaborationError(getApiErrorMessage(error, 'Process Map 잠금 갱신에 실패했습니다.'));
          });
      });
    }, 20_000);
    return () => window.clearInterval(timerId);
  }, [clientSessionId, ownedMapLocks, projectInfo?.id, updateMapLock]);

  /** Closes mutation-only surfaces immediately when the active map becomes read-only. */
  useEffect(() => {
    if (!isMapReadOnly) return;
    setToolMode('SELECT');
    setIsMapActorModalOpen(false);
    setIsActorManagerOpen(false);
    setIsPhaseManagerOpen(false);
    setContextMenu(previous => ({ ...previous, visible: false }));
  }, [isMapReadOnly]);

  /** Confirms whether unsaved workspace changes may be discarded before switching projects. */
  const confirmProjectChange = useCallback((): boolean => {
      if (!hasUnsavedChanges) return true;
      return window.confirm('저장되지 않은 변경사항이 있습니다. 프로젝트를 변경하면 변경사항이 사라집니다. 계속하시겠습니까?');
  }, [hasUnsavedChanges]);

  const objectLibraryItems = useMemo(() => {
      return buildObjectLibraryItems(diagrams);
  }, [diagrams]);

  /** Exposes every Process Overview page as an Object Library filter option. */
  const objectLibraryProcessMaps = useMemo(() => diagrams.map(diagram => ({
      diagramId: diagram.ID,
      diagramName: diagram.NAME,
  })), [diagrams]);

  const visiblePhases = useMemo(() => {
      if (!activeDiagram?.PHASES) return [];
      return activeDiagram.PHASES
          .filter(p => (p.PARENT_ID || null) === (currentViewId || null))
          .sort((a, b) => a.ORDER - b.ORDER);
  }, [activeDiagram, currentViewId]);

  // --- API Integration Handlers ---

  /** Authenticates an email account and unlocks the application gateway. */
  const handleLogin = async (email: string, password: string) => {
      try {
          const userData = await authApi.login(email, password);
          setUser(userData);
          setIsAuthBootstrapping(false);
          await restoreAuthenticatedProject();
      } catch (error) {
          console.error("Login failed", error);
          throw new Error(getApiErrorMessage(error, '로그인에 실패했습니다. 이메일과 비밀번호를 확인해주세요.'));
      }
  };

  /** Registers an email account and starts its authenticated session. */
  const handleSignup = async (email: string, password: string, name: string) => {
      try {
          const userData = await authApi.signup(email, password, name);
          setUser(userData);
          setIsAuthBootstrapping(false);
          await restoreAuthenticatedProject();
      } catch (error) {
          console.error("Signup failed", error);
          throw new Error(getApiErrorMessage(error, '회원가입에 실패했습니다. 입력값을 확인해주세요.'));
      }
  };

  /** Releases every lease owned by this tab, invalidates the session, and restores the login gateway. */
  const handleLogout = async () => {
      if (projectInfo?.id && user?.id) {
        const ownedLocks = Object.values(mapLocks).filter(lock =>
          lock.holder.id === user.id && lock.clientInstanceId === clientSessionId && lock.lockToken,
        );
        await Promise.allSettled(ownedLocks.map(async lock => {
          await collaborationApi.releaseMapLock(projectInfo.id!, lock.mapId, clientSessionId, lock.lockToken);
          forgetOwnedMapLock(projectInfo.id!, lock.mapId);
        }));
      }
      try {
        await authApi.logout();
      } catch (error) {
        console.error('Logout failed', error);
      }
      setUser(null);
      setProjectInfo(DEFAULT_PROJECT_INFO);
      setDiagrams([INITIAL_DIAGRAM]);
      setActiveDiagramId(MOCK_INITIAL_DATA.ID);
      setLastSavedSnapshot(INITIAL_WORKSPACE_SNAPSHOT);
      setAuthModal({ isOpen: true, mode: 'LOGIN' });
      setProjectMembers([]);
      setMembershipApplications([]);
      setIsParticipantManagerOpen(false);
      setMapLocks({});
      setStaleMapIds(new Set());
      setRefreshingMapIds(new Set());
      setRealtimeStatus('DISCONNECTED');
      setMapVersions({});
      setWorkspaceVersion(0);
  };

  /** Opens profile editing for the authenticated user. */
  const handleEditUser = () => {
      if (!user) return;
      setUserEditModalOpen(true);
  };
  
  /** Persists profile changes and replaces the displayed user with the server response. */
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

  const handleSaveData = useCallback(async () => {
    if (!projectInfo) {
      showToast('저장할 프로젝트를 먼저 생성하거나 불러와 주세요.', 'warning');
      return;
    }

    if (!activeDiagram) return;
    if (user && !collaborationEnabled) {
      showToast('서버 프로젝트를 먼저 불러온 후 저장해 주세요.', 'warning');
      return;
    }
    if (collaborationEnabled && (isMapReadOnly || !activeMapLock)) {
      showToast('활성 Process Map의 Lock을 획득한 후 저장할 수 있습니다.', 'warning');
      return;
    }

    try {
      if (collaborationEnabled && projectInfo.id && activeMapLock) {
        const result = await collaborationApi.saveActiveMap(
          projectInfo.id,
          activeDiagram,
          mapVersions[activeDiagram.ID] ?? 0,
          clientSessionId,
          activeMapLock.lockToken,
        );
        setMapVersions(current => ({ ...current, [activeDiagram.ID]: result.version }));
        const savedDiagram = result.diagram ?? activeDiagram;
        setDiagrams(current => current.map(diagram => diagram.ID === savedDiagram.ID ? savedDiagram : diagram));
        setLastSavedSnapshot(previous => updateWorkspaceSnapshot(previous, saved => ({
          ...saved,
          diagrams: saved.diagrams.map(diagram => diagram.ID === savedDiagram.ID ? savedDiagram : diagram),
        })));
        setStaleMapIds(current => {
          const updated = new Set(current);
          updated.delete(activeDiagram.ID);
          return updated;
        });
      } else {
        await dataApi.save({
          project: projectInfo,
          diagrams,
          updatedBy: user?.email,
          updatedAt: new Date().toISOString(),
        });
        setLastSavedSnapshot(currentWorkspaceSnapshot);
      }
      showToast('Process Map이 서버에 저장되었습니다.', 'success');
    } catch (error) {
      console.error('Save error:', error);
      showToast('서버 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }, [activeDiagram, activeMapLock, clientSessionId, collaborationEnabled, currentWorkspaceSnapshot, diagrams, isMapReadOnly, mapVersions, projectInfo, showToast, user]);

  useEffect(() => {
    if (!toast || toast.onAction) return;
    const timerId = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timerId);
  }, [toast]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    /** Requests the browser's native close confirmation while workspace changes are unsaved. */
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    /** Saves the current project for Ctrl+S regardless of the keyboard's letter case. */
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      void handleSaveData();
    };

    window.addEventListener('keydown', handleSaveShortcut);
    return () => window.removeEventListener('keydown', handleSaveShortcut);
  }, [handleSaveData]);

  /** Creates server-owned project metadata without sending the current project's identifier. */
  const handleCreateProject = async (data: ProjectInfo) => {
    let createdProjectId: string | undefined;
    try {
        const createRequest: ProjectInfo = {
          name: data.name,
          customer: data.customer,
          startDate: data.startDate,
          endDate: data.endDate,
        };
        const createdProject = await projectApi.create(createRequest);
        const newProject = { ...createdProject, myRole: createdProject.myRole ?? 'OWNER' as const };
        createdProjectId = newProject.id;
        const initialMap = { ...INITIAL_DIAGRAM, ID: generateId('map') };
        const createdMapResult = newProject.id && user
          ? await collaborationApi.createMap(newProject.id, initialMap, 0)
          : { diagram: initialMap, version: 0 };
        const createdMap = createdMapResult.diagram;
        setProjectInfo(newProject);
        setProjectMembers([]);
        setMembershipApplications([]);
        setDiagrams([createdMap]);
        setActiveDiagramId(createdMap.ID);
        setMapVersions({ [createdMap.ID]: createdMapResult.version ?? 0 });
        setLastSavedSnapshot(serializeWorkspace(newProject, [createdMap]));
        setIsProjectFormOpen(true);
        setProjectFormMode('EDIT');
    } catch (error) {
        if (createdProjectId) {
          try {
            await projectApi.delete(createdProjectId);
          } catch (rollbackError) {
            console.error('Failed to roll back project after initial map creation failure', rollbackError);
          }
        }
        console.error("Failed to create project", error);
        alert('Failed to create project.');
    }
  };

  /** Updates the active project's metadata while retaining its access role. */
  const handleUpdateProject = async (data: ProjectInfo) => {
    if (!projectInfo) return;
    try {
        const response = await projectApi.update({ ...projectInfo, ...data });
        const updated = { ...projectInfo, ...response, myRole: response.myRole ?? projectInfo.myRole };
        setProjectInfo(updated);
        setLastSavedSnapshot(previous => updateWorkspaceSnapshot(previous, saved => ({ ...saved, projectInfo: updated })));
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
         setProjectList(list.filter(project => Boolean(project.myRole)));
     } catch (error) {
         console.error("Failed to load project list", error);
         setProjectListError('프로젝트 목록을 불러오지 못했습니다. 다시 시도해 주세요.');
     } finally {
         setIsProjectListLoading(false);
     }
  };

  /** Opens the project selector without discarding or replacing the active workspace. */
  const handleLoadProjectRequest = () => {
      void handleLoadProjectList();
  };

  /** Opens the new-project form only after the user accepts discarding unsaved changes. */
  const handleNewProjectRequest = () => {
      if (!confirmProjectChange()) return;
      setProjectFormMode('CREATE');
      setIsProjectFormOpen(true);
  };

  /** Opens the current-project metadata form in edit mode. */
  const handleEditProjectRequest = () => {
      setProjectFormMode('EDIT');
      setIsProjectFormOpen(true);
      if (projectRole === 'OWNER') void refreshCollaboration();
  };

  /** Opens participant management from the PROJECT toolbar and refreshes its server state. */
  const handleOpenParticipantManager = () => {
      setIsParticipantManagerOpen(true);
      setCollaborationError(null);
      if (collaborationEnabled) void refreshCollaboration();
  };

  /** Loads the selected project's metadata and replaces the complete Process Map workspace. */
  const handleLoadProjectDetail = async (project: ProjectInfo) => {
      if (!project.id) return;
      if (projectInfo?.id === project.id) {
          setProjectListError(null);
          setIsProjectListOpen(false);
          return;
      }
      if (!confirmProjectChange()) return;
      if (projectInfo?.id && ownedMapLocks.length > 0) {
          const releaseResults = await Promise.allSettled(ownedMapLocks.map(async lock => {
              await collaborationApi.releaseMapLock(projectInfo.id!, lock.mapId, clientSessionId, lock.lockToken);
              forgetOwnedMapLock(projectInfo.id!, lock.mapId);
          }));
          if (releaseResults.some(result => result.status === 'rejected')) {
              showToast('일부 기존 Lock은 만료 시 자동 해제됩니다.', 'warning');
          }
          setMapLocks({});
      }
      setLoadingProjectId(project.id);
      setProjectListError(null);
      try {
          const loadedData = await dataApi.load(project.id);
          if (!loadedData?.diagrams?.length) throw new Error('The project has no Process Maps.');
          const loadedDiagrams = applySharedMapNameStyle(loadedData.diagrams).map(normalizeAutomaticLayout);

          const loadedProject = loadedData?.project ? { ...project, ...loadedData.project } : project;
          setProjectInfo(loadedProject);
          setProjectMembers([]);
          setMembershipApplications([]);
          setDiagrams(loadedDiagrams);
          setLastSavedSnapshot(serializeWorkspace(loadedProject, loadedDiagrams));
          setWorkspaceVersion(loadedData.version ?? loadedProject.version ?? 0);
          setMapVersions(loadedData.mapVersions ?? {});
          setActiveDiagramId(loadedDiagrams[0].ID);
          setCurrentViewId(null);
          setViewStack([]);
          setSelectedNodeIds(new Set());
          setSelectedLinkIds(new Set());
          setSelectedPhaseId(null);
          setSelectedRoleId(null);
          setMasterRoles({});
          setMapLocks({});
          setStaleMapIds(new Set());
          setRefreshingMapIds(new Set());
          setIsObjectListMode(false);
          setIsProjectListOpen(false);
          try {
              await projectApi.setLastViewed(project.id);
          } catch (error) {
              showToast(getApiErrorMessage(error, 'The last viewed project could not be recorded.'), 'warning');
          }
      } catch (error) {
          console.error("Failed to load project data", error);
          setProjectListError('선택한 프로젝트의 Process Map을 불러오지 못했습니다.');
      } finally {
          setLoadingProjectId(null);
      }
  };

  /** Restores the server-recorded last project, falling back to the first approved membership. */
  const restoreAuthenticatedProject = async (): Promise<void> => {
      try {
          const lastViewed = await projectApi.getLastViewed();
          if (lastViewed?.id && lastViewed.myRole) {
              await handleLoadProjectDetail(lastViewed);
              return;
          }
          const approvedProjects = (await projectApi.getList()).filter(project => Boolean(project.myRole));
          if (approvedProjects[0]) await handleLoadProjectDetail(approvedProjects[0]);
      } catch (error) {
          showToast(getApiErrorMessage(error, 'The project workspace could not be restored.'), 'warning');
      }
  };

  /** Acquires the active Process Map lease and enables editing after server confirmation. */
  const handleAcquireMapLock = async () => {
      if (!projectInfo?.id || !activeDiagram) return;
      setCollaborationBusy(true);
      setCollaborationError(null);
      try {
          const lock = await collaborationApi.acquireMapLock(projectInfo.id, activeDiagram.ID, clientSessionId);
          updateMapLock(activeDiagram.ID, lock);
          lastPublishedDiagramRef.current = JSON.stringify(activeDiagram);
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, 'Process Map Lock을 획득하지 못했습니다.'));
      } finally {
          setCollaborationBusy(false);
      }
  };

  /** Releases the active Process Map lease owned by this browser tab. */
  const handleReleaseMapLock = async () => {
      if (!projectInfo?.id || !activeDiagram || !activeMapLock) return;
      setCollaborationBusy(true);
      try {
          await collaborationApi.releaseMapLock(projectInfo.id, activeDiagram.ID, clientSessionId, activeMapLock.lockToken);
          forgetOwnedMapLock(projectInfo.id, activeDiagram.ID);
          updateMapLock(activeDiagram.ID, null);
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, 'Process Map Lock을 해제하지 못했습니다.'));
      } finally {
          setCollaborationBusy(false);
      }
  };

  /** Lets an owner force-release another holder's lock with a required audit reason. */
  const handleForceReleaseMapLock = async (reason: string) => {
      if (!projectInfo?.id || !activeDiagram || projectRole !== 'OWNER') return;
      setCollaborationBusy(true);
      try {
          await collaborationApi.forceReleaseMapLock(projectInfo.id, activeDiagram.ID, reason);
          forgetOwnedMapLock(projectInfo.id, activeDiagram.ID);
          updateMapLock(activeDiagram.ID, null);
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, '강제 Lock 해제에 실패했습니다.'));
      } finally {
          setCollaborationBusy(false);
      }
  };

  /** Updates one non-owner participant role and reflects the confirmed server response. */
  const handleUpdateMember = async (userId: string, role: 'ADMIN' | 'VIEWER') => {
      if (!projectInfo?.id || projectRole !== 'OWNER') return;
      try {
          const updated = await collaborationApi.updateMemberRole(projectInfo.id, userId, role);
          setProjectMembers(current => current.map(member => (member.user.id || member.user.email) === userId ? updated : member));
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, '참여자 역할을 변경하지 못했습니다.'));
      }
  };

  /** Removes one non-owner participant after server authorization. */
  const handleRemoveMember = async (userId: string) => {
      if (!projectInfo?.id || projectRole !== 'OWNER') return;
      try {
          await collaborationApi.removeMember(projectInfo.id, userId);
          setProjectMembers(current => current.filter(member => (member.user.id || member.user.email) !== userId));
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, '참여자를 제거하지 못했습니다.'));
      }
  };

  /** Adds a registered user directly with the owner's selected project role. */
  const handleAddMember = async (email: string, role: 'ADMIN' | 'VIEWER') => {
      if (!projectInfo?.id || projectRole !== 'OWNER') return;
      setCollaborationBusy(true);
      setCollaborationError(null);
      try {
          const added = await collaborationApi.addMember(projectInfo.id, email, role);
          setProjectMembers(current => [...current.filter(member => member.user.id !== added.user.id), added]);
          showToast(`${email} participant was added.`, 'success');
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, 'The participant could not be added.'));
      } finally {
          setCollaborationBusy(false);
      }
  };

  /** Approves one pending membership request and moves the applicant into the participant list. */
  const handleApproveApplication = async (applicationId: string) => {
      if (!projectInfo?.id || projectRole !== 'OWNER') return;
      setCollaborationBusy(true);
      setCollaborationError(null);
      try {
          const member = await collaborationApi.approveMembershipApplication(projectInfo.id, applicationId);
          setMembershipApplications(current => current.filter(application => application.id !== applicationId));
          setProjectMembers(current => [...current.filter(item => item.user.id !== member.user.id), member]);
          showToast('The membership application was approved.', 'success');
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, 'The membership application could not be approved.'));
      } finally {
          setCollaborationBusy(false);
      }
  };

  /** Rejects one pending membership request and removes it from the owner's queue. */
  const handleRejectApplication = async (applicationId: string) => {
      if (!projectInfo?.id || projectRole !== 'OWNER') return;
      setCollaborationBusy(true);
      setCollaborationError(null);
      try {
          await collaborationApi.rejectMembershipApplication(projectInfo.id, applicationId);
          setMembershipApplications(current => current.filter(application => application.id !== applicationId));
          showToast('The membership application was rejected.', 'success');
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, 'The membership application could not be rejected.'));
      } finally {
          setCollaborationBusy(false);
      }
  };

  /** Submits a share-code membership application for owner review. */
  const handleJoinProject = async (code: string) => {
      setCollaborationBusy(true);
      setCollaborationError(null);
      try {
          await collaborationApi.joinProject(code);
          setCollaborationError(null);
          showToast('Your project participation request was submitted.', 'success');
      } catch (error) {
          setCollaborationError(getApiErrorMessage(error, '공유코드로 프로젝트에 참여하지 못했습니다.'));
      } finally {
          setCollaborationBusy(false);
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
              if (type === 'fill') initialColor = node.NAME_FILL_COLOR || node.BACKGROUND_COLOR || initialColor;
              if (type === 'stroke') initialColor = node.BORDER_COLOR || initialColor;
              if (type === 'text') initialColor = node.NAME_TEXT_COLOR || node.TEXT_COLOR || initialColor;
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
                  if (type === 'fill') selectedNodeIds.forEach(id => updateNode(id, { BACKGROUND_COLOR: color, NAME_FILL_COLOR: color }));
                  else if (type === 'stroke') selectedNodeIds.forEach(id => updateNode(id, { BORDER_COLOR: color })); 
                  else if (type === 'text') selectedNodeIds.forEach(id => updateNode(id, { TEXT_COLOR: color, NAME_TEXT_COLOR: color }));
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
      if (diagramContainsObject(activeDiagram, nodeData)) {
          showToast('동일한 Process Object가 현재 Process Map에 이미 사용 중입니다.', 'warning');
          return;
      }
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
           ...(nodeData.TYPE === NodeType.UNIT_PROCESS ? {
             NAME_FILL_COLOR: lastSelectedObjectColors?.NAME_FILL_COLOR ?? defaultFillColor ?? nodeData.NAME_FILL_COLOR,
             NAME_TEXT_COLOR: lastSelectedObjectColors?.NAME_TEXT_COLOR ?? defaultTextColor ?? nodeData.NAME_TEXT_COLOR,
             PROCESS_ID_FILL_COLOR: lastSelectedObjectColors?.PROCESS_ID_FILL_COLOR ?? defaultFillColor ?? nodeData.PROCESS_ID_FILL_COLOR,
             PROCESS_ID_TEXT_COLOR: lastSelectedObjectColors?.PROCESS_ID_TEXT_COLOR ?? defaultTextColor ?? nodeData.PROCESS_ID_TEXT_COLOR,
           } : {}),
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
    if (isMapReadOnly) return;
    if ((updates.NAME !== undefined || updates.MAP_NAME_STYLE !== undefined) && projectRole !== 'OWNER') return;
    const newDiagrams = [...diagrams];
    const idx = diagrams.findIndex(d => d.ID === activeDiagram.ID);
    if (idx >= 0) {
        newDiagrams[idx] = { ...activeDiagram, ...updates };
        setDiagrams(newDiagrams);
    }
  };

  const updateDiagramById = (id: string, updates: Partial<DiagramData>) => {
      if (isMapReadOnly) return;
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
        if (isMapReadOnly) return;

        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNodeIds.size > 0) {
            e.preventDefault();
            updateDiagram(removeNodesById(activeDiagram, selectedNodeIds));
            setSelectedNodeIds(new Set());
            setSelectedLinkIds(new Set());
            return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLinkIds.size > 0) {
            e.preventDefault();
            updateDiagram({ LINKS: activeDiagram.LINKS.filter(link => !selectedLinkIds.has(link.ID)) });
            setSelectedLinkIds(new Set());
            return;
        }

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
  }, [selectedLinkIds, selectedNodeIds, activeDiagram, updateLink, isMapReadOnly]);

  /** Reorders Process Maps while preserving each map's stable identifier and active selection. */
  const reorderDiagrams = async (fromIndex: number, toIndex: number) => {
      const newDiagrams = [...diagrams];
      const [moved] = newDiagrams.splice(fromIndex, 1);
      newDiagrams.splice(toIndex, 0, moved);
      setDiagrams(newDiagrams);
      if (!user) return;
      if (!collaborationEnabled || !projectInfo?.id) {
          setDiagrams(diagrams);
          showToast('서버 프로젝트를 불러온 후 Map 순서를 변경할 수 있습니다.', 'warning');
          return;
      }
      try {
          await collaborationApi.reorderMaps(projectInfo.id, newDiagrams.map(diagram => diagram.ID));
          setLastSavedSnapshot(previous => updateWorkspaceSnapshot(previous, saved => ({
              ...saved,
              diagrams: reorderSavedDiagrams(saved.diagrams, newDiagrams.map(diagram => diagram.ID)),
          })));
      } catch (error) {
          setDiagrams(diagrams);
          showToast(getApiErrorMessage(error, 'Process Map 순서를 저장하지 못했습니다.'), 'error');
      }
  };

  /** Applies the OWNER-controlled Map Name presentation to every page in the project. */
  const updateSharedMapNameStyle = (updates: Partial<NonNullable<DiagramData['MAP_NAME_STYLE']>>) => {
      if (isMapReadOnly || projectRole !== 'OWNER') return;
      const shared = { ...getMapNameStyle(activeDiagram.MAP_NAME_STYLE), ...updates };
      setDiagrams(current => current.map(diagram => ({ ...diagram, MAP_NAME_STYLE: { ...shared } })));
  };

  /** Duplicates a complete Process Map with fresh aggregate identifiers. */
  const duplicateDiagram = async (diagramId: string) => {
      const sourceDiagram = diagrams.find(d => d.ID === diagramId);
      if (!sourceDiagram) return;

      const newId = generateId('map');
      const idMap = new Map<string, string>();
      
      const newNodes = sourceDiagram.NODES.map(node => {
          const nodeId = generateId('node');
          idMap.set(node.ID, nodeId);
          return { ...withoutNodeAuditTimestamps(node), ID: nodeId };
      });
      newNodes.forEach(n => { if (n.PARENT_ID && idMap.has(n.PARENT_ID)) n.PARENT_ID = idMap.get(n.PARENT_ID)!; });

      const newRoles = sourceDiagram.ROLES.map(r => { const rid = generateId('role'); idMap.set(r.ID, rid); return { ...r, ID: rid }; });
      newRoles.forEach(r => { if (r.PARENT_ID && idMap.has(r.PARENT_ID)) r.PARENT_ID = idMap.get(r.PARENT_ID)!; });
      
      const newPhases = (sourceDiagram.PHASES || []).map(p => { const pid = generateId('phase'); idMap.set(p.ID, pid); return { ...p, ID: pid }; });

      const newLinks = sourceDiagram.LINKS.map(l => {
          const lid = generateId('link');
          return { ...l, ID: lid, SOURCE_ID: idMap.get(l.SOURCE_ID) || l.SOURCE_ID, TARGET_ID: idMap.get(l.TARGET_ID) || l.TARGET_ID, PARENT_ID: (l.PARENT_ID && idMap.has(l.PARENT_ID)) ? idMap.get(l.PARENT_ID)! : l.PARENT_ID };
      });

      let newDiagram: DiagramData = {
          ...sourceDiagram, ID: newId, NAME: `${sourceDiagram.NAME} (Copy)`, NODES: newNodes, LINKS: newLinks, ROLES: newRoles, PHASES: newPhases
      };

      const sourceIndex = diagrams.findIndex(d => d.ID === diagramId);
      if (user) {
          if (!collaborationEnabled || !projectInfo?.id) {
              showToast('서버 프로젝트를 불러온 후 Map을 복제할 수 있습니다.', 'warning');
              return;
          }
          try {
              const created = await collaborationApi.createMap(projectInfo.id, newDiagram, sourceIndex + 1);
              newDiagram = created.diagram;
              if (created.version !== undefined) setMapVersions(current => ({ ...current, [created.diagram.ID]: created.version! }));
          } catch (error) {
              showToast(getApiErrorMessage(error, 'Process Map을 복제하지 못했습니다.'), 'error');
              return;
          }
      }
      const newDiagrams = [...diagrams];
      newDiagrams.splice(sourceIndex + 1, 0, newDiagram);
      setDiagrams(newDiagrams);
      setActiveDiagramId(newDiagram.ID);
      if (user && projectInfo?.id) {
          setLastSavedSnapshot(previous => updateWorkspaceSnapshot(previous, saved => ({
              ...saved,
              diagrams: [
                  ...reorderSavedDiagrams(saved.diagrams, newDiagrams.map(diagram => diagram.ID)),
                  ...(saved.diagrams.some(diagram => diagram.ID === newDiagram.ID) ? [] : [newDiagram]),
              ].sort((left, right) => newDiagrams.findIndex(diagram => diagram.ID === left.ID) - newDiagrams.findIndex(diagram => diagram.ID === right.ID)),
          })));
          try {
              const lock = await collaborationApi.acquireMapLock(projectInfo.id, newDiagram.ID, clientSessionId);
              updateMapLock(newDiagram.ID, lock);
              lastPublishedDiagramRef.current = JSON.stringify(newDiagram);
          } catch (error) {
              setCollaborationError(getApiErrorMessage(error, '복제한 Process Map의 Lock을 획득하지 못했습니다.'));
          }
      }
  };

  /** Deletes one Process Map after releasing a lock owned by this browser tab. */
  const deleteDiagram = async (id: string) => {
      if (diagrams.length <= 1) { alert("Cannot delete the only remaining Process Map."); return; }
      if (user) {
          if (!collaborationEnabled || !projectInfo?.id) {
              showToast('서버 프로젝트를 불러온 후 Map을 삭제할 수 있습니다.', 'warning');
              return;
          }
          const targetLock = mapLocks[id];
          const ownsTargetLock = Boolean(
              targetLock
              && targetLock.holder.id === user.id
              && targetLock.clientInstanceId === clientSessionId
              && targetLock.lockToken,
          );
          try {
              if (ownsTargetLock && targetLock?.lockToken) {
                  await collaborationApi.releaseMapLock(projectInfo.id, id, clientSessionId, targetLock.lockToken);
                  forgetOwnedMapLock(projectInfo.id, id);
                  updateMapLock(id, null);
              }
              await collaborationApi.deleteMap(projectInfo.id, id);
          } catch (error) {
              showToast(getApiErrorMessage(error, 'Process Map을 삭제하지 못했습니다.'), 'error');
              return;
          }
      }
      const newDiagrams = diagrams.filter(d => d.ID !== id);
      setDiagrams(newDiagrams);
      setMapVersions(current => Object.fromEntries(Object.entries(current).filter(([mapId]) => mapId !== id)));
      if (user && projectInfo) {
          setLastSavedSnapshot(previous => updateWorkspaceSnapshot(previous, saved => ({
              ...saved,
              diagrams: saved.diagrams.filter(diagram => diagram.ID !== id),
          })));
      }
      updateMapLock(id, null);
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

  /** Creates a Process Map whose selected leaf actors initially share the full paper height. */
  const createDiagramWithActors = async (selectedRoleNames: Set<string>) => {
      const raw = getGlobalRoleHierarchy();
      const rolesToCreate: Role[] = [];
      const nameToRoleMap = new Map<string, Role>();
      
      Array.from(selectedRoleNames).forEach((name, idx) => {
          const globalDef = raw[name];
          const newRole: Role = {
              ID: generateId('role'), NAME: name, HEIGHT: 150, ORDER: idx,
              SIZE_ADJUSTED: false, COLOR: globalDef?.color, TEXT_COLOR: globalDef?.textColor, PARENT_ID: null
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

      let newMap = normalizeAutomaticLayout({
          ID: generateId('map'), NAME: 'New Process Map', DESCRIPTION: '', NODES: [], LINKS: [], ROLES: rolesToCreate, PHASES: [], PAPER_SIZE: DEFAULT_PAPER_SIZE,
          MAP_NAME_STYLE: { ...getMapNameStyle(activeDiagram.MAP_NAME_STYLE) },
      });
      if (user) {
          if (!collaborationEnabled || !projectInfo?.id) {
              showToast('서버 프로젝트를 불러온 후 Map을 생성할 수 있습니다.', 'warning');
              return;
          }
          try {
              const created = await collaborationApi.createMap(projectInfo.id, newMap, diagrams.length);
              newMap = created.diagram;
              if (created.version !== undefined) setMapVersions(current => ({ ...current, [created.diagram.ID]: created.version! }));
          } catch (error) {
              showToast(getApiErrorMessage(error, 'Process Map을 생성하지 못했습니다.'), 'error');
              return;
          }
      }
      
      const newDiagrams = [...diagrams, newMap];
      setDiagrams(newDiagrams);
      setActiveDiagramId(newMap.ID);
      setCurrentViewId(null);
      setViewStack([]);
      setIsMapActorModalOpen(false);
      if (user && projectInfo?.id) {
          setLastSavedSnapshot(previous => updateWorkspaceSnapshot(previous, saved => ({
              ...saved,
              diagrams: [...saved.diagrams, newMap],
          })));
      }
      if (user && projectInfo?.id && realtimeStatus === 'CONNECTED') {
          try {
              const lock = await collaborationApi.acquireMapLock(projectInfo.id, newMap.ID, clientSessionId);
              updateMapLock(newMap.ID, lock);
              lastPublishedDiagramRef.current = JSON.stringify(newMap);
          } catch (error) {
              setCollaborationError(getApiErrorMessage(error, '새 Process Map의 Lock을 획득하지 못했습니다.'));
          }
      }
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
                  SIZE_ADJUSTED: false, COLOR: def?.color || '#f3f4f6', TEXT_COLOR: def?.textColor || '#000000', PARENT_ID: null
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

      const previousLeafIds = getLeafRolesInDisplayOrder(currentDiagram.ROLES).map(role => role.ID).join('|');
      const nextLeafIds = getLeafRolesInDisplayOrder(nextRoles).map(role => role.ID).join('|');
      const paper = getPaperDimensions(currentDiagram.PAPER_SIZE);
      const availableHeight = paper.height
        - getMapNameContentOffset(currentDiagram.MAP_NAME_STYLE)
        - (visiblePhases.length > 0 ? (currentDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT) : 0);
      const appliedRoles = previousLeafIds === nextLeafIds
          ? nextRoles
          : distributeRoleHeights(nextRoles, availableHeight);
      const finalDiagrams = updatedDiagrams.map(d => d.ID === activeDiagramId ? { ...d, ROLES: appliedRoles } : d);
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

    const inheritedFillColor = defaultFillColor ?? (type === NodeType.TEXT_INPUT ? 'transparent' : (type === NodeType.TEXT_OUTPUT ? '#ffffff' : undefined));
    const inheritedStrokeColor = defaultStrokeColor ?? (type === NodeType.TEXT_INPUT ? 'transparent' : undefined);
    const inheritedTextColor = defaultTextColor ?? undefined;
    const newNode: NodeData = {
      ID: generateId('node'), TYPE: type, PARENT_ID: currentViewId, X: x, Y: y, WIDTH: width, HEIGHT: height,
      LABEL: type === NodeType.UNIT_PROCESS ? 'New Process' : 
             type === NodeType.GROUP_DIVISION ? 'New Division' : 
             type === NodeType.START ? 'Start' : type === NodeType.END ? 'End' : 
             type === NodeType.TEXT_INPUT ? 'Text Input' : type === NodeType.TEXT_OUTPUT ? 'New Output' : 'New Object',
      PROCESS_ID: (type === NodeType.UNIT_PROCESS && !noId) ? 'P-New' : undefined,
      HELP_VISIBLE: type === NodeType.HELP ? false : undefined,
      BACKGROUND_COLOR: inheritedFillColor,
      BORDER_COLOR: inheritedStrokeColor,
      TEXT_COLOR: inheritedTextColor,
      NAME_FILL_COLOR: type === NodeType.UNIT_PROCESS ? (lastSelectedObjectColors?.NAME_FILL_COLOR ?? inheritedFillColor) : undefined,
      NAME_TEXT_COLOR: type === NodeType.UNIT_PROCESS ? (lastSelectedObjectColors?.NAME_TEXT_COLOR ?? inheritedTextColor) : undefined,
      PROCESS_ID_FILL_COLOR: type === NodeType.UNIT_PROCESS && !noId
        ? (lastSelectedObjectColors?.PROCESS_ID_FILL_COLOR ?? inheritedFillColor)
        : undefined,
      PROCESS_ID_TEXT_COLOR: type === NodeType.UNIT_PROCESS && !noId
        ? (lastSelectedObjectColors?.PROCESS_ID_TEXT_COLOR ?? inheritedTextColor)
        : undefined,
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

  /** Copies the selected object subtrees and begins dragging only their visible roots. */
  const copyNodesForDrag = (nodeIds: string[], deltaX: number, deltaY: number) => {
    const selectedIds = new Set(nodeIds);
    const copiedIds = new Set(selectedIds);
    let foundDescendant = true;

    while (foundDescendant) {
      foundDescendant = false;
      activeDiagram.NODES.forEach(node => {
        if (node.PARENT_ID && copiedIds.has(node.PARENT_ID) && !copiedIds.has(node.ID)) {
          copiedIds.add(node.ID);
          foundDescendant = true;
        }
      });
    }

    const idMap = new Map<string, string>();
    activeDiagram.NODES.forEach(node => {
      if (copiedIds.has(node.ID)) idMap.set(node.ID, generateId('node'));
    });
    const copiedRootIds = new Set(
      nodeIds.map(nodeId => idMap.get(nodeId)).filter((nodeId): nodeId is string => Boolean(nodeId)),
    );

    const copiedNodes = activeDiagram.NODES
      .filter(node => copiedIds.has(node.ID))
      .map(node => {
        const isVisibleRoot = selectedIds.has(node.ID);
        return {
          ...withoutNodeAuditTimestamps(node),
          ID: idMap.get(node.ID)!,
          PARENT_ID: node.PARENT_ID && idMap.has(node.PARENT_ID) ? idMap.get(node.PARENT_ID)! : node.PARENT_ID,
          X: isVisibleRoot ? node.X + deltaX : node.X,
          Y: isVisibleRoot ? node.Y + deltaY : node.Y,
        };
      });

    const copiedLinks = activeDiagram.LINKS
      .filter(link => copiedIds.has(link.SOURCE_ID) && copiedIds.has(link.TARGET_ID))
      .map(link => ({
        ...link,
        ID: generateId('link'),
        SOURCE_ID: idMap.get(link.SOURCE_ID)!,
        TARGET_ID: idMap.get(link.TARGET_ID)!,
        PARENT_ID: link.PARENT_ID && idMap.has(link.PARENT_ID) ? idMap.get(link.PARENT_ID)! : link.PARENT_ID,
      }));

    const copiedRootNodes = copiedNodes.filter(node => copiedRootIds.has(node.ID));
    updateDiagram({
      NODES: [...activeDiagram.NODES, ...copiedNodes],
      LINKS: [...activeDiagram.LINKS, ...copiedLinks],
    });
    setSelectedNodeIds(new Set(copiedRootNodes.map(node => node.ID)));
    setSelectedLinkIds(new Set());
    return copiedRootNodes.map(node => ({ id: node.ID, x: node.X, y: node.Y }));
  };

  const resizeNode = (id: string, x: number, y: number, width: number, height: number) => {
      updateNode(id, { X: x, Y: y, WIDTH: width, HEIGHT: height });
  };

  /** Deletes every requested Object in one immutable Diagram update. */
  const deleteNodes = (ids: Iterable<string>) => {
      updateDiagram(removeNodesById(activeDiagram, ids));
      setSelectedNodeIds(new Set());
      setSelectedLinkIds(new Set());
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
  const addLink = (sourceId: string, targetId: string, sourceAnchor?: Coordinates, targetAnchor?: Coordinates) => {
    const newLink: LinkData = {
      ID: generateId('link'), 
      SOURCE_ID: sourceId, 
      TARGET_ID: targetId, 
      PARENT_ID: currentViewId, 
      ...DEFAULT_NEW_LINK,
      SOURCE_ANCHOR: sourceAnchor,
      TARGET_ANCHOR: targetAnchor,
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

  /** Updates one role and records explicit height edits as manual sizing. */
  const updateRole = (id: string, updates: Partial<Role>) => {
    const adjustedUpdates = updates.HEIGHT === undefined ? updates : { ...updates, SIZE_ADJUSTED: true };
    const newRoles = activeDiagram.ROLES.map(r => r.ID === id ? { ...r, ...adjustedUpdates } : r);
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

  /** Deletes a role subtree and refills the paper when the remaining lanes are automatic. */
  const deleteRole = (id: string) => {
      const toDelete = new Set<string>([id]);
      const findChildren = (pid: string) => { activeDiagram.ROLES.forEach(r => { if (r.PARENT_ID === pid) { toDelete.add(r.ID); findChildren(r.ID); } }); };
      findChildren(id);
      const remainingRoles = activeDiagram.ROLES.filter(r => !toDelete.has(r.ID));
      const remainingLeaves = getLeafRolesInDisplayOrder(remainingRoles);
      const paper = getPaperDimensions(activeDiagram.PAPER_SIZE);
      const availableHeight = paper.height
        - getMapNameContentOffset(activeDiagram.MAP_NAME_STYLE)
        - (visiblePhases.length > 0 ? (activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT) : 0);
      updateDiagram({
          ROLES: remainingLeaves.some(role => role.SIZE_ADJUSTED === true)
              ? remainingRoles
              : distributeRoleHeights(remainingRoles, availableHeight),
      });
  };

  /** Adds a phase and redistributes its sibling row evenly across the paper width. */
  const addPhase = (name: string) => {
      if (!name.trim()) return;
      const newPhase: Phase = { 
          ID: generateId('phase'), 
          NAME: name, 
          WIDTH: 200, 
          SIZE_ADJUSTED: false,
          HEIGHT: DEFAULT_PHASE_HEIGHT, 
          ORDER: visiblePhases.length,
          PARENT_ID: currentViewId 
      };
      const allPhases = [...(activeDiagram.PHASES || []), newPhase];
      const siblingIds = new Set([...visiblePhases.map(phase => phase.ID), newPhase.ID]);
      const paper = getPaperDimensions(activeDiagram.PAPER_SIZE);
      const resizedPhases = distributePhaseWidths(allPhases, siblingIds, paper.width - getRoleHeaderWidth(activeDiagram.ROLES));
      const leafRoles = getLeafRolesInDisplayOrder(activeDiagram.ROLES);
      const resizedRoles = leafRoles.some(role => role.SIZE_ADJUSTED === true)
          ? activeDiagram.ROLES
          : distributeRoleHeights(
              activeDiagram.ROLES,
              paper.height - getMapNameContentOffset(activeDiagram.MAP_NAME_STYLE) - (activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT),
          );
      updateDiagram({ PHASES: resizedPhases, ROLES: resizedRoles });
      setNewPhaseName('');
  };

  /** Updates one phase and records explicit width edits as manual sizing. */
  const updatePhase = (id: string, updates: Partial<Phase>) => {
      const adjustedUpdates = updates.WIDTH === undefined ? updates : { ...updates, SIZE_ADJUSTED: true };
      const newPhases = (activeDiagram.PHASES || []).map(p => p.ID === id ? { ...p, ...adjustedUpdates } : p);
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
          paper.height - getMapNameContentOffset(activeDiagram.MAP_NAME_STYLE) - phaseHeaderHeight,
      );
      const resizedRoles = activeDiagram.ROLES.map(role => {
          const resizedHeight = roleHeights.get(role.ID);
          return resizedHeight === undefined ? role : { ...role, HEIGHT: resizedHeight, SIZE_ADJUSTED: true };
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
          return resizedWidth === undefined ? phase : { ...phase, WIDTH: resizedWidth, SIZE_ADJUSTED: true };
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
          return resizedHeight === undefined ? role : { ...role, HEIGHT: resizedHeight, SIZE_ADJUSTED: true };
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
      const phaseSegments = visiblePhases.map(phase => ({ id: phase.ID, size: phase.WIDTH, minimum: 50 }));
      const phaseWidths = visiblePhases.some(phase => phase.SIZE_ADJUSTED === true)
          ? fitBoundedSegments(phaseSegments, paper.width - getRoleHeaderWidth(activeDiagram.ROLES))
          : distributeSegmentsEvenly(phaseSegments, paper.width - getRoleHeaderWidth(activeDiagram.ROLES));
      const leafRoles = getLeafRolesInDisplayOrder(activeDiagram.ROLES);
      const hasPhases = visiblePhases.length > 0;
      const verticalSegments = [
          ...(hasPhases ? [{ id: PHASE_HEADER_SEGMENT_ID, size: activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT, minimum: 30 }] : []),
          ...leafRoles.map(role => ({ id: role.ID, size: role.HEIGHT, minimum: 50 })),
      ];
      const fittedVerticalSegments = leafRoles.some(role => role.SIZE_ADJUSTED === true)
          ? fitBoundedSegments(verticalSegments, paper.height)
          : new Map([
              ...(hasPhases ? [[PHASE_HEADER_SEGMENT_ID, activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT] as [string, number]] : []),
              ...distributeSegmentsEvenly(
                  leafRoles.map(role => ({ id: role.ID, size: role.HEIGHT, minimum: 50 })),
                  paper.height
                    - getMapNameContentOffset(activeDiagram.MAP_NAME_STYLE)
                    - (hasPhases ? (activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT) : 0),
              ),
          ]);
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

  /** Deletes a phase and refills automatic phase and role segments within the paper. */
  const deletePhase = (id: string) => {
      const newPhases = (activeDiagram.PHASES || []).filter(p => p.ID !== id);
      const remainingVisiblePhases = visiblePhases.filter(phase => phase.ID !== id);
      const paper = getPaperDimensions(activeDiagram.PAPER_SIZE);
      const resizedPhases = remainingVisiblePhases.some(phase => phase.SIZE_ADJUSTED === true)
          ? newPhases
          : distributePhaseWidths(
              newPhases,
              new Set(remainingVisiblePhases.map(phase => phase.ID)),
              paper.width - getRoleHeaderWidth(activeDiagram.ROLES),
          );
      const leafRoles = getLeafRolesInDisplayOrder(activeDiagram.ROLES);
      const resizedRoles = leafRoles.some(role => role.SIZE_ADJUSTED === true)
          ? activeDiagram.ROLES
          : distributeRoleHeights(
              activeDiagram.ROLES,
              paper.height
                - getMapNameContentOffset(activeDiagram.MAP_NAME_STYLE)
                - (remainingVisiblePhases.length > 0 ? (activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT) : 0),
          );
      updateDiagram({ PHASES: resizedPhases, ROLES: resizedRoles });
  };

  /** Imports Process Map diagrams and normalizes segments that have no manual size history. */
  const handleImport = (file: File) => {
      const reader = new FileReader();
      reader.onload = (event) => {
          try {
              const imported = JSON.parse(event.target?.result as string);
              if (Array.isArray(imported)) setDiagrams(applySharedMapNameStyle(imported).map(normalizeAutomaticLayout));
          } catch (error) {
              console.error('Invalid JSON', error);
          }
      };
      reader.readAsText(file);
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

  /** Downloads the active Process Map as a resolution-independent SVG file. */
  const handleDownloadSvg = () => {
    const svgElement = document.querySelector<SVGSVGElement>('#process-map-svg');
    if (!svgElement) return;
    const paper = getPaperDimensions(activeDiagram.PAPER_SIZE || DEFAULT_PAPER_SIZE);
    const source = serializeSvgForExport(svgElement, paper.width, paper.height);
    downloadBlob(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }), `${activeDiagram.NAME.replace(/\s+/g, '_')}.svg`);
  };

  /** Renders the active Process Map SVG into a PNG image download. */
  const handleDownloadImage = () => {
    const svgElement = document.querySelector<SVGSVGElement>('#process-map-svg');
    if (!svgElement) return;
    const paper = getPaperDimensions(activeDiagram.PAPER_SIZE || DEFAULT_PAPER_SIZE);
    const source = serializeSvgForExport(svgElement, paper.width, paper.height);
    const sourceUrl = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
    const image = new Image();

    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = paper.width;
      canvas.height = paper.height;
      const context = canvas.getContext('2d');
      if (!context) {
        URL.revokeObjectURL(sourceUrl);
        showToast('이미지 변환을 위한 Canvas를 생성하지 못했습니다.', 'error');
        return;
      }

      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(sourceUrl);
      canvas.toBlob(blob => {
        if (blob) downloadBlob(blob, `${activeDiagram.NAME.replace(/\s+/g, '_')}.png`);
        else showToast('PNG 이미지 생성에 실패했습니다.', 'error');
      }, 'image/png');
    };

    image.onerror = () => {
      URL.revokeObjectURL(sourceUrl);
      showToast('SVG를 이미지로 변환하지 못했습니다.', 'error');
    };
    image.src = sourceUrl;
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
                      items.push({
                        label: 'Delete',
                        danger: true,
                        onClick: () => deleteNodes(selectedNodeIds.has(node.ID) ? selectedNodeIds : [node.ID]),
                      });
                      if (isGroupChild) { items.push({ label: 'Ungroup (Remove from Parent)', onClick: () => ungroupNode(node.ID) }); }
                      break;
                  case NodeType.START: case NodeType.END:
                      addColorOptions();
                      items.push({ separator: true, label: '', onClick: () => {} });
                      items.push({
                        label: 'Delete',
                        danger: true,
                        onClick: () => deleteNodes(selectedNodeIds.has(node.ID) ? selectedNodeIds : [node.ID]),
                      });
                      break;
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
  const activeToolbarFillColor = toolbarSelectedNode?.NAME_FILL_COLOR ?? toolbarSelectedNode?.BACKGROUND_COLOR ?? toolbarSelectedRole?.COLOR ?? defaultFillColor ?? '#ffffff';
  const activeToolbarStrokeColor = toolbarSelectedNode?.BORDER_COLOR ?? toolbarSelectedLink?.COLOR ?? defaultStrokeColor ?? COLORS.nodeBorder;
  const activeToolbarTextColor = toolbarSelectedNode?.NAME_TEXT_COLOR ?? toolbarSelectedNode?.TEXT_COLOR ?? toolbarSelectedRole?.TEXT_COLOR ?? defaultTextColor ?? '#1f2937';

  /** Selects one Process Map without acquiring, releasing, or transferring another page's lease. */
  const handleSelectDiagram = (id: string, openDetails = false) => {
    if (id === activeDiagramId) {
      if (openDetails) setIsSidebarOpen(true);
      return;
    }
    setActiveDiagramId(id);
    setCurrentViewId(null);
    setViewStack([]);
    setSelectedNodeIds(new Set());
    setSelectedLinkIds(new Set());
    setSelectedPhaseId(null);
    setSelectedRoleId(null);
    setIsObjectListMode(false);
    if (openDetails) setIsSidebarOpen(true);
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden text-gray-800 font-sans select-none">
      <Toolbar 
        user={user}
        projectInfo={projectInfo} currentTool={toolMode} onSetTool={mode => { if (!isMapReadOnly || mode === 'SELECT') setToolMode(mode); }} onAddProcessMap={initAddDiagram} onManageActors={isMapReadOnly ? () => showToast('읽기 전용 상태입니다.', 'warning') : initActorManager} onManagePhases={isMapReadOnly ? () => showToast('읽기 전용 상태입니다.', 'warning') : () => setIsPhaseManagerOpen(true)} onAlign={isMapReadOnly ? () => undefined : handleAlign}
        onOpenColorPicker={isMapReadOnly ? () => showToast('읽기 전용 상태입니다.', 'warning') : handleToolbarColorAction}
        activeLineStyle={activeToolbarLineStyle}
        activeLineWidth={activeToolbarLineWidth}
        activeFillColor={activeToolbarFillColor}
        activeStrokeColor={activeToolbarStrokeColor}
        activeTextColor={activeToolbarTextColor}
        activeArrowShape={selectedLinkIds.size === 1 ? (activeDiagram.LINKS.find(l => l.ID === Array.from(selectedLinkIds)[0])?.END_MARKER || defaultArrowShape) : defaultArrowShape}
        onLineStyleChange={isMapReadOnly ? () => undefined : handleLineStyleChange}
        onLineWidthChange={isMapReadOnly ? () => undefined : handleLineWidthChange}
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
        onImport={isMapReadOnly ? () => showToast('읽기 전용 상태에서는 가져올 수 없습니다.', 'warning') : handleImport}
        onDownloadImage={handleDownloadImage} onDownloadSvg={handleDownloadSvg} onSaveData={handleSaveData} onNewProject={handleNewProjectRequest} onEditProject={collaborationEnabled && projectRole === 'VIEWER' ? () => showToast('VIEWER는 프로젝트 정보를 수정할 수 없습니다.', 'warning') : handleEditProjectRequest} onLoadProject={handleLoadProjectRequest} onManageParticipants={handleOpenParticipantManager}
        onLoginClick={() => setAuthModal({ isOpen: true, mode: 'LOGIN' })} onSignupClick={() => setAuthModal({ isOpen: true, mode: 'SIGNUP' })} onLogout={handleLogout}
        onEditUser={handleEditUser}
        isObjectListMode={isObjectListMode}
        onToggleObjectList={handleToggleObjectList}
        editingDisabled={isMapReadOnly}
      />

      {user && (
        <CollaborationControls
          enabled={collaborationEnabled}
          open={isParticipantManagerOpen}
          role={projectRole}
          members={projectMembers}
          applications={membershipApplications}
          mapLock={activeMapLock}
          realtimeStatus={realtimeStatus}
          readOnly={isMapReadOnly}
          ownsLock={ownsActiveMapLock}
          busy={collaborationBusy}
          error={collaborationError}
          onRefresh={() => void refreshCollaboration()}
          onClose={() => setIsParticipantManagerOpen(false)}
          onAcquireLock={() => void handleAcquireMapLock()}
          onReleaseLock={() => void handleReleaseMapLock()}
          onForceReleaseLock={reason => void handleForceReleaseMapLock(reason)}
          onUpdateMember={(userId, role) => void handleUpdateMember(userId, role)}
          onRemoveMember={userId => void handleRemoveMember(userId)}
          onAddMember={(email, role) => void handleAddMember(email, role)}
          onApproveApplication={applicationId => void handleApproveApplication(applicationId)}
          onRejectApplication={applicationId => void handleRejectApplication(applicationId)}
          onJoinProject={code => void handleJoinProject(code)}
        />
      )}
      
      <div className="flex flex-1 overflow-hidden">
        <SidebarLeft 
          diagrams={diagrams} 
          activeDiagramId={activeDiagramId} 
          onSelectDiagram={id => void handleSelectDiagram(id)}
          onDoubleClickDiagram={id => void handleSelectDiagram(id, true)}
          onReorderDiagrams={isMapReadOnly ? () => undefined : reorderDiagrams} onContextMenu={(e, t, id) => { if (!isMapReadOnly) handleContextMenu(e, t, id); }} onUpdateDiagram={isMapReadOnly ? () => undefined : updateDiagramById}
          onAddProcessMap={initAddDiagram}
          staleDiagramIds={staleMapIds}
          refreshingDiagramIds={refreshingMapIds}
          onRefreshDiagram={mapId => void refreshProcessMap(mapId)}
          mapLocks={mapLocks}
        />
        
        <Canvas 
          mapName={activeDiagram.NAME}
          mapNameStyle={getMapNameStyle(activeDiagram.MAP_NAME_STYLE)}
          nodes={activeDiagram.NODES} links={activeDiagram.LINKS} roles={activeDiagram.ROLES} phases={visiblePhases} phaseHeight={activeDiagram.PHASE_HEIGHT || DEFAULT_PHASE_HEIGHT} paperSize={activeDiagram.PAPER_SIZE || DEFAULT_PAPER_SIZE} hideProcessIds={activeDiagram.HIDE_PROCESS_IDS}
          viewStack={viewStack} currentViewId={currentViewId} toolMode={toolMode} selectedNodeIds={selectedNodeIds} selectedLinkIds={selectedLinkIds} 
          onNodesMove={moveNodes} onCopyNodesForDrag={copyNodesForDrag} onNodeResize={resizeNode} onRoleResize={handleRoleResize} onRoleReorder={reorderRoles} onPhaseResize={handlePhaseResize} onPhaseHeightChange={handlePhaseHeightChange} onPaperSizeChange={handlePaperSizeChange}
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
          readOnly={isMapReadOnly}
          needsRefresh={staleMapIds.has(activeDiagram.ID)}
          refreshing={refreshingMapIds.has(activeDiagram.ID)}
          onRefresh={() => void refreshProcessMap(activeDiagram.ID)}
          onMapNameStyleChange={updateSharedMapNameStyle}
          canDragMapName={projectRole === 'OWNER' && !isMapReadOnly}
        />
        
        <SidebarRight 
            selectedNode={selectedNodeIds.size === 1 ? activeDiagram.NODES.find(n => n.ID === Array.from(selectedNodeIds)[0]) || null : null} 
            selectedLink={selectedLinkIds.size === 1 ? activeDiagram.LINKS.find(l => l.ID === Array.from(selectedLinkIds)[0]) || null : null}
            selectedPhase={selectedPhaseId ? activeDiagram.PHASES?.find(p => p.ID === selectedPhaseId) || null : null}
            selectedRole={selectedRoleId ? activeDiagram.ROLES.find(r => r.ID === selectedRoleId) || null : null}
            activeDiagram={activeDiagram} isOpen={isSidebarOpen} onClose={() => { setIsSidebarOpen(false); setIsObjectListMode(false); }} 
            onUpdateNode={updateNode} onUpdateLink={updateLink} onUpdatePhase={updatePhase} onUpdateRole={updateRole} onUpdateDiagram={updateDiagram} 
            onUpdateMapNameStyle={updateSharedMapNameStyle}
            canEditMapName={projectRole === 'OWNER' && !isMapReadOnly}
            onDelete={() => { 
                if (selectedNodeIds.size > 0) deleteNodes(selectedNodeIds);
                else if (selectedLinkIds.size > 0) selectedLinkIds.forEach(id => deleteLink(id)); 
                else if (selectedPhaseId) { deletePhase(selectedPhaseId); setSelectedPhaseId(null); }
                else if (selectedRoleId) { deleteRole(selectedRoleId); setSelectedRoleId(null); }
                else if (selectedNodeIds.size === 0 && selectedLinkIds.size === 0 && !selectedPhaseId && !selectedRoleId) { if (confirm('Delete Map?')) deleteDiagram(activeDiagramId); }
            }}
            isObjectListMode={isObjectListMode}
            objectLibraryItems={objectLibraryItems}
            processMapOptions={objectLibraryProcessMaps}
            onNavigateToDiagram={diagramId => handleSelectDiagram(diagramId, true)}
            readOnly={isMapReadOnly}
        />
      </div>

      {contextMenu.visible && !isMapReadOnly && <ContextMenu x={contextMenu.x} y={contextMenu.y} items={getContextMenuOptions()} onClose={() => setContextMenu({ ...contextMenu, visible: false })} />}

      <ProjectFormModal title={projectFormMode === 'CREATE' ? 'New Project' : 'Project Info'} isOpen={isProjectFormOpen} onClose={() => setIsProjectFormOpen(false)} onSave={projectFormMode === 'CREATE' ? handleCreateProject : handleUpdateProject} initialData={projectFormMode === 'CREATE' ? null : projectInfo} />
      <ProjectListModal isOpen={isProjectListOpen} onClose={() => setIsProjectListOpen(false)} projects={projectList} onSelect={handleLoadProjectDetail} isLoading={isProjectListLoading} loadingProjectId={loadingProjectId} error={projectListError} onRetry={handleLoadProjectList} />
      <AuthModal initialMode={authModal.mode} isOpen={authModal.isOpen} onClose={() => setAuthModal({ ...authModal, isOpen: false })} onLogin={handleLogin} onSignup={handleSignup} canClose={Boolean(user)} />
      
      <UserEditModal isOpen={userEditModalOpen} onClose={() => setUserEditModalOpen(false)} user={user} onSave={handleSaveUserInfo} />
      <ColorPickerModal isOpen={colorPickerState.isOpen} onClose={() => setColorPickerState({ ...colorPickerState, isOpen: false })} initialColor={colorPickerState.initialColor} title={colorPickerState.title} onSelect={colorPickerState.onApply} />

      {isAuthBootstrapping && <div className="fixed inset-0 z-[13000] flex items-center justify-center bg-slate-950 text-sm font-semibold text-white">Restoring your secure session…</div>}

      {toast && (
        <div role={toast.type === 'error' ? 'alert' : 'status'} aria-live="polite" className={`fixed bottom-5 right-5 z-[12000] flex min-w-[320px] max-w-md items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-2xl ${toast.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : toast.type === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
          {toast.type === 'success' ? <CheckCircle2 size={20} className="shrink-0" /> : <AlertCircle size={20} className="shrink-0" />}
          <span className="flex-1">{toast.message}</span>
          {toast.onAction && toast.actionLabel && (
            <button
              type="button"
              onClick={() => {
                const action = toast.onAction;
                setToast(null);
                action?.();
              }}
              className="shrink-0 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            >
              {toast.actionLabel}
            </button>
          )}
          <button type="button" onClick={() => setToast(null)} aria-label="Close notification" className="rounded p-1 opacity-60 hover:bg-black/5 hover:opacity-100"><X size={16} /></button>
        </div>
      )}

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
