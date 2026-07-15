import type { ProcessMap } from '../types/processMap';

const API_ROOT = '/api/process-maps';

/**
 * Converts an unsuccessful API response into a user-safe error.
 */
async function createApiError(response: Response): Promise<Error> {
  let message = `요청을 처리하지 못했습니다. (${response.status})`;

  try {
    const body = (await response.json()) as { message?: string };
    if (body.message) {
      message = body.message;
    }
  } catch {
    // A non-JSON error body carries no additional safe message for the UI.
  }

  return new Error(message);
}

/**
 * Loads one process map from the backend REST API.
 */
export async function getProcessMap(mapId: string, signal?: AbortSignal): Promise<ProcessMap> {
  const response = await fetch(`${API_ROOT}/${encodeURIComponent(mapId)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw await createApiError(response);
  }

  return (await response.json()) as ProcessMap;
}

/**
 * Persists one complete process map snapshot to the backend REST API.
 */
export async function saveProcessMap(map: ProcessMap): Promise<ProcessMap> {
  const response = await fetch(`${API_ROOT}/${encodeURIComponent(map.id)}`, {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(map),
  });

  if (!response.ok) {
    throw await createApiError(response);
  }

  return (await response.json()) as ProcessMap;
}
