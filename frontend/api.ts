
import axios from 'axios';
import { User, ProjectInfo, DiagramData, OAuthProvider } from './types';
import { getMockProjectData, getMockProjects } from './mockProjects';

// API Base URL configuration
const API_BASE_URL = '/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

interface ProjectDataResponse {
  diagrams: DiagramData[];
  project?: ProjectInfo;
}

/** Identifies a successful HTTP response whose payload does not match the API contract. */
class InvalidApiResponseError extends Error {}

/** Allows mock fallback only for missing/unavailable endpoints or invalid Vite fallback payloads. */
function canUseProjectMock(error: unknown): boolean {
  if (error instanceof InvalidApiResponseError) return true;
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === undefined || [404, 502, 503, 504].includes(status);
}

/** Verifies that an API payload is a usable registered-project list. */
export function isProjectListResponse(value: unknown): value is ProjectInfo[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'object' && item !== null && typeof (item as ProjectInfo).name === 'string');
}

/** Verifies that an API payload contains a Process Map collection. */
export function isProjectDataResponse(value: unknown): value is ProjectDataResponse {
  return typeof value === 'object' && value !== null && Array.isArray((value as ProjectDataResponse).diagrams);
}

// --- Auth API ---

export const authApi = {
  /** Accepts any locally valid credentials and returns a deterministic mock user. */
  login: async (email: string, password: string) => {
    void password;
    const storedName = window.localStorage.getItem(`process-map-user:${email}`);
    return {
      email,
      name: storedName || email.split('@')[0],
      token: `mock-${Date.now()}`,
    } satisfies User;
  },

  /** Registers a mock user name locally without persisting the password. */
  signup: async (email: string, password: string, name: string) => {
    void password;
    window.localStorage.setItem(`process-map-user:${email}`, name);
    return {
      email,
      name,
      token: `mock-${Date.now()}`,
    } satisfies User;
  },

  /** Returns a provider-specific mock profile without contacting an external OAuth service. */
  oauthLogin: async (provider: OAuthProvider) => {
    const profiles: Record<OAuthProvider, User> = {
      google: { email: 'google.user@gmail.com', name: 'Google User' },
      naver: { email: 'naver.user@naver.com', name: 'Naver User' },
      kakao: { email: 'kakao.user@kakao.com', name: 'Kakao User' },
    };

    return {
      ...profiles[provider],
      token: `mock-oauth-${provider}-${Date.now()}`,
    };
  },

  updateUser: async (user: User) => {
    const response = await apiClient.put<User>('/auth/user', user);
    return response.data;
  }
};

// --- Project API ---

export const projectApi = {
  /** Loads registered projects and falls back to development data when the backend is unavailable. */
  getList: async () => {
    try {
      const response = await apiClient.get<ProjectInfo[]>('/projects');
      if (!isProjectListResponse(response.data)) throw new InvalidApiResponseError('Invalid project-list response.');
      return response.data;
    } catch (error) {
      if (!canUseProjectMock(error)) throw error;
      console.warn('Project API unavailable; using mock projects.');
      return getMockProjects();
    }
  },

  // Get project detail (optional, if details are separate from list)
  getDetail: async (projectId: string) => {
    const response = await apiClient.get<ProjectInfo>(`/projects/${projectId}`);
    return response.data;
  },

  // Create new project
  create: async (project: ProjectInfo) => {
    const response = await apiClient.post<ProjectInfo>('/projects', project);
    return response.data;
  },

  // Update existing project info
  update: async (project: ProjectInfo) => {
    const response = await apiClient.put<ProjectInfo>(`/projects/${project.id}`, project);
    return response.data;
  },

  // Delete project
  delete: async (projectId: string) => {
    const response = await apiClient.delete(`/projects/${projectId}`);
    return response.data;
  }
};

// --- Process Data API (Save/Load) ---

export const dataApi = {
  // Save entire process map data
  save: async (payload: {
    project: ProjectInfo;
    diagrams: DiagramData[];
    updatedBy?: string;
    updatedAt: string;
  }) => {
    const response = await apiClient.post('/process-data/save', payload);
    return response.data;
  },

  /** Loads all Process Maps for a project and falls back to its development dataset. */
  load: async (projectId: string) => {
    try {
      const response = await apiClient.get<ProjectDataResponse>(`/process-data/${projectId}`);
      if (!isProjectDataResponse(response.data)) throw new InvalidApiResponseError('Invalid project-data response.');
      return response.data;
    } catch (error) {
      const mockRecord = getMockProjectData(projectId);
      if (mockRecord && canUseProjectMock(error)) return mockRecord;
      throw error;
    }
  }
};
