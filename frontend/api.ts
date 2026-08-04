import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import {
  User,
  ProjectInfo,
  DiagramData,
  ProcessMapLock,
  ProjectMember,
  ProjectMembershipApplication,
  ProjectRole,
  ProjectShareCode,
} from './types';
import { getClientInstanceId } from './clientInstance';
import { API_BASE_PATH } from './proxyConfig';

const API_BASE_URL = API_BASE_PATH;
let accessToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

interface RawAuthResponse {
  id: number | string;
  email: string;
  name: string;
  token: string;
}

interface RawUserResponse {
  id: number | string;
  email: string;
  name: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface ProjectDataResponse {
  diagrams: DiagramData[];
  project?: ProjectInfo;
  version?: number;
  mapVersions?: Record<string, number>;
}

export interface ActiveMapSaveResponse {
  diagram?: DiagramData;
  version: number;
  updatedAt?: string;
}

export interface ProcessMapMutationResponse {
  diagram: DiagramData;
  version?: number;
}

interface RawProject extends Omit<ProjectInfo, 'id' | 'myRole'> {
  id: number | string;
  role?: ProjectRole;
}

interface RawMember {
  memberId: number | string;
  userId: number | string;
  email: string;
  name: string;
  role: ProjectRole;
}

interface RawMembershipApplication {
  applicationId?: number | string;
  membershipApplicationId?: number | string;
  projectMemberId?: number | string;
  projectId?: number | string;
  projectName?: string;
  userId?: number | string;
  email?: string;
  name?: string;
  requestedRole?: Exclude<ProjectRole, 'OWNER'>;
  role?: Exclude<ProjectRole, 'OWNER'>;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt?: string;
  createdAt?: string;
}

interface RawShareCode {
  shareCodeId: number | string;
  code?: string;
  role: Exclude<ProjectRole, 'OWNER'>;
  expiresAt?: string | null;
  maxUseCount?: number | null;
  useCount?: number;
  active: boolean;
}

interface RawLock {
  projectId?: number | string;
  mapId?: string;
  processMapId: number | string;
  holderUserId: number | string;
  holderName: string;
  holderEmail: string;
  clientInstanceId: string;
  acquiredAt?: string;
  expiresAt?: string;
  leaseExpiresAt?: string;
  version: number;
  lockToken?: string | null;
  renewAfterSeconds?: number;
}

interface RawDiagramResponse {
  processMapId: number | string;
  version: number;
  diagram: DiagramData;
}

/** Normalizes the backend's flat authentication DTO into the UI session contract. */
export function adaptAuthResponse(raw: RawAuthResponse): AuthResponse {
  return { accessToken: raw.token, user: adaptUser(raw) };
}

/** Normalizes numeric backend user identifiers for stable client-side equality checks. */
export function adaptUser(raw: RawUserResponse): User {
  return { id: String(raw.id), email: raw.email, name: raw.name };
}

/** Renames the backend project role field while preserving its optimistic version. */
export function adaptProject(raw: RawProject): ProjectInfo {
  const { role, ...project } = raw;
  return { ...project, id: String(raw.id), myRole: role };
}

/** Nests the backend member identity under the UI's public user object. */
export function adaptMember(raw: RawMember, projectId: string): ProjectMember {
  return {
    projectId,
    user: { id: String(raw.userId), email: raw.email, name: raw.name },
    role: raw.role,
    joinedAt: '',
  };
}

/** Normalizes a pending membership request while tolerating legacy identifier field names. */
export function adaptMembershipApplication(raw: RawMembershipApplication, scopedProjectId = ''): ProjectMembershipApplication {
  return {
    id: String(raw.applicationId ?? raw.membershipApplicationId ?? raw.projectMemberId ?? raw.userId ?? ''),
    projectId: String(raw.projectId ?? scopedProjectId),
    applicant: { id: raw.userId === undefined ? undefined : String(raw.userId), email: raw.email ?? '', name: raw.name ?? '' },
    requestedRole: raw.requestedRole ?? raw.role ?? 'VIEWER',
    status: raw.status ?? 'PENDING',
    requestedAt: raw.requestedAt ?? raw.createdAt ?? '',
  };
}

/** Maps backend invitation identifiers and active state to the UI contract. */
export function adaptShareCode(raw: RawShareCode): ProjectShareCode {
  return {
    id: String(raw.shareCodeId),
    code: raw.code ?? '',
    role: raw.role,
    expiresAt: raw.expiresAt ?? undefined,
    maxUseCount: raw.maxUseCount ?? undefined,
    useCount: raw.useCount,
    revoked: !raw.active,
  };
}

/** Combines the path scope with the backend's flat lock-holder response. */
export function adaptLock(raw: RawLock, projectId: string, mapId: string, retainedToken = ''): ProcessMapLock {
  return {
    projectId: raw.projectId === undefined ? projectId : String(raw.projectId),
    mapId: raw.mapId ?? mapId,
    lockToken: raw.lockToken || retainedToken,
    clientInstanceId: raw.clientInstanceId,
    holder: { id: String(raw.holderUserId), email: raw.holderEmail, name: raw.holderName },
    acquiredAt: raw.acquiredAt ?? '',
    expiresAt: raw.expiresAt ?? raw.leaseExpiresAt ?? '',
    version: raw.version,
    renewAfterSeconds: raw.renewAfterSeconds,
  };
}

interface RetriableRequest extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

/** Stores the short-lived access token in memory for REST and STOMP authorization. */
export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** Returns the current in-memory access token without persisting it in browser storage. */
export function getAccessToken(): string | null {
  return accessToken;
}

/** Refreshes one access token while concurrent unauthorized requests share the same promise. */
export async function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = refreshClient.post<RawAuthResponse>('/auth/refresh')
      .then(response => {
        const session = adaptAuthResponse(response.data);
        setAccessToken(session.accessToken);
        return session.accessToken;
      })
      .catch(error => {
        setAccessToken(null);
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

apiClient.interceptors.request.use(config => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

apiClient.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const request = error.config as RetriableRequest | undefined;
    const isPublicAuthRequest = ['/auth/login', '/auth/signup', '/auth/refresh'].some(path => request?.url?.includes(path));
    if (error.response?.status !== 401 || !request || request._retry || isPublicAuthRequest) throw error;
    request._retry = true;
    const token = await refreshAccessToken();
    request.headers.Authorization = `Bearer ${token}`;
    return apiClient.request(request);
  },
);

/** Extracts a server-provided user message while retaining a safe fallback. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : fallback;
  const data = error.response?.data as { message?: unknown } | undefined;
  return typeof data?.message === 'string' && data.message.trim() ? data.message : fallback;
}

/** Verifies that an API payload is a usable registered-project list. */
export function isProjectListResponse(value: unknown): value is ProjectInfo[] {
  return Array.isArray(value) && value.every(item => typeof item === 'object' && item !== null && typeof (item as ProjectInfo).name === 'string');
}

/** Verifies that an API payload contains a Process Map collection. */
export function isProjectDataResponse(value: unknown): value is ProjectDataResponse {
  return typeof value === 'object' && value !== null && Array.isArray((value as ProjectDataResponse).diagrams);
}

export const authApi = {
  /** Rotates the refresh cookie and updates the shared in-memory access token. */
  refresh: refreshAccessToken,
  /** Authenticates an email account and stores its access token in memory. */
  login: async (email: string, password: string): Promise<User> => {
    const response = await apiClient.post<RawAuthResponse>('/auth/login', { email, password, clientInstanceId: getClientInstanceId() });
    const session = adaptAuthResponse(response.data);
    setAccessToken(session.accessToken);
    return session.user;
  },

  /** Registers an email account and starts its authenticated session. */
  signup: async (email: string, password: string, name: string): Promise<User> => {
    const response = await apiClient.post<RawAuthResponse>('/auth/signup', { email, password, name, clientInstanceId: getClientInstanceId() });
    const session = adaptAuthResponse(response.data);
    setAccessToken(session.accessToken);
    return session.user;
  },

  /** Restores the current user using the refresh cookie when necessary. */
  me: async (): Promise<User> => {
    const response = await apiClient.get<RawUserResponse>('/auth/me');
    return adaptUser(response.data);
  },

  /** Invalidates the refresh session and clears the in-memory access token. */
  logout: async (): Promise<void> => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setAccessToken(null);
    }
  },

  /** Updates the authenticated user's profile and optional password. */
  updateUser: async (user: User): Promise<User> => {
    const response = await apiClient.put<RawUserResponse>('/auth/user', {
      name: user.name,
      ...(user.password ? { password: user.password } : {}),
    });
    return adaptUser(response.data);
  },
};

export const projectApi = {
  /** Loads only server-authorized projects without development-data fallback. */
  getList: async (): Promise<ProjectInfo[]> => {
    const response = await apiClient.get<RawProject[]>('/projects');
    if (!Array.isArray(response.data)) throw new Error('Invalid project-list response.');
    return response.data.map(adaptProject);
  },
  /** Loads one project's metadata. */
  getDetail: async (projectId: string): Promise<ProjectInfo> => adaptProject((await apiClient.get<RawProject>(`/projects/${projectId}`)).data),
  /** Loads the authenticated user's last successfully viewed approved project. */
  getLastViewed: async (): Promise<ProjectInfo | null> => {
    const response = await apiClient.get<RawProject | null>('/projects/last-viewed');
    return response.status === 204 || !response.data ? null : adaptProject(response.data);
  },
  /** Records a successful project selection for the user's next authenticated session. */
  setLastViewed: async (projectId: string): Promise<ProjectInfo> =>
    adaptProject((await apiClient.put<RawProject>(`/projects/${projectId}/last-viewed`)).data),
  /** Creates project metadata using a server-assigned identifier. */
  create: async (project: ProjectInfo): Promise<ProjectInfo> => adaptProject((await apiClient.post<RawProject>('/projects', {
    name: project.name,
    customer: project.customer,
    startDate: project.startDate,
    endDate: project.endDate,
  })).data),
  /** Updates existing project metadata. */
  update: async (project: ProjectInfo): Promise<ProjectInfo> => adaptProject((await apiClient.put<RawProject>(`/projects/${project.id}`, {
    name: project.name,
    customer: project.customer,
    startDate: project.startDate,
    endDate: project.endDate,
  }, { headers: { 'If-Match': String(project.version ?? 0) } })).data),
  /** Deletes one project. */
  delete: async (projectId: string): Promise<void> => { await apiClient.delete(`/projects/${projectId}`); },
};

export const dataApi = {
  /** Demo workspaces remain local and deliberately do not call a production aggregate endpoint. */
  save: async (_payload: { project: ProjectInfo; diagrams: DiagramData[]; updatedBy?: string; updatedAt: string }): Promise<void> => undefined,
  /** Loads authorized Process Maps from the backend aggregate list endpoint. */
  load: async (projectId: string): Promise<ProjectDataResponse> => {
    const response = await apiClient.get<RawDiagramResponse[]>(`/projects/${projectId}/process-maps`);
    if (!Array.isArray(response.data)) throw new Error('Invalid project-data response.');
    return {
      diagrams: response.data.map(item => item.diagram),
      mapVersions: Object.fromEntries(response.data.map(item => [item.diagram.ID, item.version])),
    };
  },
  /** Loads one authorized Process Map without replacing the rest of the project workspace. */
  loadMap: async (projectId: string, mapId: string): Promise<ProcessMapMutationResponse> => {
    const response = await apiClient.get<RawDiagramResponse>(`/projects/${projectId}/process-maps/${mapId}`);
    return { diagram: response.data.diagram, version: response.data.version };
  },
};

export const collaborationApi = {
  /** Loads project participants visible to the authenticated member. */
  getMembers: async (projectId: string): Promise<ProjectMember[]> => (await apiClient.get<RawMember[]>(`/projects/${projectId}/members`)).data.map(member => adaptMember(member, projectId)),
  /** Changes one participant's project role. */
  updateMemberRole: async (projectId: string, userId: string, role: Exclude<ProjectRole, 'OWNER'>): Promise<ProjectMember> =>
    adaptMember((await apiClient.patch<RawMember>(`/projects/${projectId}/members/${userId}`, { role })).data, projectId),
  /** Removes one participant from a project. */
  removeMember: async (projectId: string, userId: string): Promise<void> => { await apiClient.delete(`/projects/${projectId}/members/${userId}`); },
  /** Adds a registered account to a project with an owner-selected role. */
  addMember: async (projectId: string, email: string, role: Exclude<ProjectRole, 'OWNER'>): Promise<ProjectMember> =>
    adaptMember((await apiClient.post<RawMember>(`/projects/${projectId}/members`, { email, role })).data, projectId),
  /** Loads owner-visible membership applications awaiting a decision. */
  getMembershipApplications: async (projectId: string): Promise<ProjectMembershipApplication[]> =>
    (await apiClient.get<RawMembershipApplication[]>(`/projects/${projectId}/membership-applications`)).data.map(item => adaptMembershipApplication(item, projectId)),
  /** Approves a pending membership application. */
  approveMembershipApplication: async (projectId: string, applicationId: string): Promise<ProjectMember> =>
    adaptMember((await apiClient.post<RawMember>(`/projects/${projectId}/membership-applications/${applicationId}/approve`)).data, projectId),
  /** Rejects a pending membership application. */
  rejectMembershipApplication: async (projectId: string, applicationId: string): Promise<void> => {
    await apiClient.post(`/projects/${projectId}/membership-applications/${applicationId}/reject`);
  },
  /** Submits a project membership application through a server-issued share code. */
  joinProject: async (code: string): Promise<ProjectMembershipApplication> =>
    adaptMembershipApplication((await apiClient.post<RawMembershipApplication>('/project-memberships/join', { code })).data),
  /** Loads active project share codes. */
  getShareCodes: async (projectId: string): Promise<ProjectShareCode[]> => (await apiClient.get<RawShareCode[]>(`/projects/${projectId}/share-codes`)).data.map(adaptShareCode),
  /** Creates a role-bound project share code. */
  createShareCode: async (projectId: string, role: Exclude<ProjectRole, 'OWNER'>, expiresAt?: string, maxUseCount?: number): Promise<ProjectShareCode> =>
    adaptShareCode((await apiClient.post<RawShareCode>(`/projects/${projectId}/share-codes`, { role, expiresAt, maxUseCount })).data),
  /** Revokes an active project share code. */
  revokeShareCode: async (projectId: string, shareCodeId: string): Promise<void> => { await apiClient.delete(`/projects/${projectId}/share-codes/${shareCodeId}`); },
  /** Loads the current lock holder for one Process Map. */
  getMapLock: async (projectId: string, mapId: string): Promise<ProcessMapLock | null> =>
    apiClient.get<RawLock | null>(`/projects/${projectId}/process-maps/${mapId}/lock`).then(response => response.data ? adaptLock(response.data, projectId, mapId) : null),
  /** Acquires one Process Map editing lease. */
  acquireMapLock: async (projectId: string, mapId: string, clientSessionId: string): Promise<ProcessMapLock> =>
    adaptLock((await apiClient.post<RawLock>(`/projects/${projectId}/process-maps/${mapId}/lock`, { clientInstanceId: clientSessionId })).data, projectId, mapId),
  /** Renews an owned Process Map editing lease. */
  renewMapLock: async (projectId: string, mapId: string, clientSessionId: string, lockToken: string): Promise<ProcessMapLock> =>
    adaptLock((await apiClient.put<RawLock>(`/projects/${projectId}/process-maps/${mapId}/lock/renew`, { clientInstanceId: clientSessionId }, { headers: { 'X-Lock-Token': lockToken } })).data, projectId, mapId, lockToken),
  /** Releases an owned Process Map editing lease. */
  releaseMapLock: async (projectId: string, mapId: string, clientSessionId: string, lockToken: string): Promise<void> => {
    await apiClient.delete(`/projects/${projectId}/process-maps/${mapId}/lock`, { data: { clientInstanceId: clientSessionId }, headers: { 'X-Lock-Token': lockToken } });
  },
  /** Forces release of another user's lock with an auditable owner reason. */
  forceReleaseMapLock: async (projectId: string, mapId: string, reason: string): Promise<void> => {
    await apiClient.delete(`/projects/${projectId}/process-maps/${mapId}/lock/force`, { data: { reason } });
  },
  /** Saves only the actively locked Process Map. */
  saveActiveMap: async (projectId: string, diagram: DiagramData, version: number, clientSessionId: string, lockToken: string): Promise<ActiveMapSaveResponse> =>
    apiClient.put<RawDiagramResponse>(`/projects/${projectId}/process-maps/${diagram.ID}`, { diagram, clientInstanceId: clientSessionId }, { headers: { 'If-Match': String(version), 'X-Lock-Token': lockToken } })
      .then(response => ({ diagram: response.data.diagram, version: response.data.version })),
  /** Creates one project Process Map at its requested display position. */
  createMap: async (projectId: string, diagram: DiagramData, displayOrder: number): Promise<ProcessMapMutationResponse> => {
    const response = await apiClient.post<RawDiagramResponse>(`/projects/${projectId}/process-maps`, { diagram, displayOrder });
    return { diagram: response.data.diagram, version: response.data.version };
  },
  /** Deletes one server Process Map after authorization and lock validation. */
  deleteMap: async (projectId: string, mapKey: string): Promise<void> => { await apiClient.delete(`/projects/${projectId}/process-maps/${mapKey}`); },
  /** Persists the complete Process Map display order after one drag operation. */
  reorderMaps: async (projectId: string, mapKeys: string[]): Promise<void> => { await apiClient.put(`/projects/${projectId}/process-maps/order`, { mapKeys }); },
};
