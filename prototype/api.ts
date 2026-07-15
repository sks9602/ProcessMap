
import axios from 'axios';
import { User, ProjectInfo, DiagramData } from './types';

// API Base URL configuration
const API_BASE_URL = '/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// --- Auth API ---

export const authApi = {
  login: async (email: string, password: string) => {
    const response = await apiClient.post<User>('/auth/login', { email, password });
    return response.data;
  },

  signup: async (email: string, password: string, name: string) => {
    const response = await apiClient.post<User>('/auth/signup', { email, password, name });
    return response.data;
  },

  updateUser: async (user: User) => {
    const response = await apiClient.put<User>('/auth/user', user);
    return response.data;
  }
};

// --- Project API ---

export const projectApi = {
  // Get list of projects
  getList: async () => {
    const response = await apiClient.get<ProjectInfo[]>('/projects');
    return response.data;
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

  // Load process map data for a specific project
  load: async (projectId: string) => {
    // Expected response structure: { diagrams: DiagramData[], project: ProjectInfo, ... }
    const response = await apiClient.get<{ diagrams: DiagramData[], project?: ProjectInfo }>(`/process-data/${projectId}`);
    return response.data;
  }
};
