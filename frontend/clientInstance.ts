import type { ProcessMapLock } from './types';

let clientInstanceId: string | null = null;
const CLIENT_INSTANCE_STORAGE_KEY = 'processmap.client-instance-id';
const LOCK_OWNERSHIP_STORAGE_PREFIX = 'processmap.lock-ownership';

interface StoredLockOwnership {
  projectId: string;
  mapId: string;
  holderUserId: string;
  clientInstanceId: string;
  lockToken: string;
}

/** Returns session storage when browser policy permits per-tab persistence. */
function getSessionStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Builds a per-project and per-map storage key for one tab's lock proof. */
function getLockOwnershipStorageKey(projectId: string, mapId: string): string {
  return `${LOCK_OWNERSHIP_STORAGE_PREFIX}:${projectId}:${mapId}`;
}

/** Reads one session-storage value without allowing browser policy failures to break the UI. */
function readSessionValue(key: string): string | null {
  try {
    return getSessionStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Writes one session-storage value when per-tab persistence is available. */
function writeSessionValue(key: string, value: string): void {
  try {
    getSessionStorage()?.setItem(key, value);
  } catch {
    // Continue with in-memory ownership when storage is unavailable.
  }
}

/** Removes one session-storage value without surfacing browser policy failures. */
function removeSessionValue(key: string): void {
  try {
    getSessionStorage()?.removeItem(key);
  } catch {
    // An unavailable store has no recoverable value to remove.
  }
}

/** Returns one stable identifier shared by authentication, lock, save, and live-change requests in this tab. */
export function getClientInstanceId(): string {
  if (!clientInstanceId) {
    const stored = readSessionValue(CLIENT_INSTANCE_STORAGE_KEY)?.trim();
    clientInstanceId = stored && stored.length <= 100
      ? stored
      : typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `client-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    writeSessionValue(CLIENT_INSTANCE_STORAGE_KEY, clientInstanceId);
  }
  return clientInstanceId;
}

/** Persists an acquired lock token only within the current browser tab. */
export function rememberOwnedMapLock(lock: ProcessMapLock): void {
  if (!lock.lockToken) return;
  const ownership: StoredLockOwnership = {
    projectId: lock.projectId,
    mapId: lock.mapId,
    holderUserId: lock.holder.id || '',
    clientInstanceId: lock.clientInstanceId,
    lockToken: lock.lockToken,
  };
  writeSessionValue(
    getLockOwnershipStorageKey(lock.projectId, lock.mapId),
    JSON.stringify(ownership),
  );
}

/** Removes this tab's cached ownership proof after release or authoritative mismatch. */
export function forgetOwnedMapLock(projectId: string, mapId: string): void {
  removeSessionValue(getLockOwnershipStorageKey(projectId, mapId));
}

/** Restores a token only when the server lock still matches this user and browser tab. */
export function reconcileStoredLockOwnership(
  serverLock: ProcessMapLock | null,
  projectId: string,
  mapId: string,
  userId: string,
  currentClientInstanceId: string,
): ProcessMapLock | null {
  const key = getLockOwnershipStorageKey(projectId, mapId);
  const serialized = readSessionValue(key);
  if (!serverLock || !serialized) {
    if (!serverLock) removeSessionValue(key);
    return serverLock;
  }
  try {
    const stored = JSON.parse(serialized) as Partial<StoredLockOwnership>;
    const matches = stored.projectId === projectId
      && stored.mapId === mapId
      && stored.holderUserId === userId
      && stored.clientInstanceId === currentClientInstanceId
      && serverLock.projectId === projectId
      && serverLock.mapId === mapId
      && serverLock.holder.id === userId
      && serverLock.clientInstanceId === currentClientInstanceId
      && typeof stored.lockToken === 'string'
      && stored.lockToken.length > 0;
    if (matches) return { ...serverLock, lockToken: stored.lockToken as string };
  } catch {
    // Discard malformed browser state; the server remains the lock authority.
  }
  removeSessionValue(key);
  return serverLock;
}
