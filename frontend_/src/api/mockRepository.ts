import { SAMPLE_PROCESS_MAPS, SAMPLE_PROJECT } from '../data/sampleMap';
import type { ProcessMap, ProjectInfo } from '../types/processMap';

const WORKSPACE_KEY = 'process-map.mock-workspace.v1';

export interface MockWorkspace { projects: ProjectInfo[]; activeProjectId: string; maps: ProcessMap[]; }

/** Loads locally persisted mock data and falls back to bundled samples. */
export function loadMockWorkspace(): MockWorkspace {
  try {
    const stored = localStorage.getItem(WORKSPACE_KEY);
    if (stored) return JSON.parse(stored) as MockWorkspace;
  } catch {
    // A malformed or unavailable local store must not block the offline editor.
  }
  return { projects: [SAMPLE_PROJECT], activeProjectId: SAMPLE_PROJECT.id, maps: SAMPLE_PROCESS_MAPS };
}

/** Persists the current workspace until the backend API becomes available. */
export function saveMockWorkspace(workspace: MockWorkspace): void {
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(workspace));
  } catch {
    // Private browsing or storage quotas can disable persistence without disabling editing.
  }
}
