import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProcessMapLock } from './types';

describe('browser-tab lock persistence', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.resetModules();
  });

  /** Keeps one client instance identifier across a full module reload in the same tab. */
  it('restores the client instance identifier after refresh', async () => {
    const firstModule = await import('./clientInstance');
    const firstId = firstModule.getClientInstanceId();
    vi.resetModules();
    const refreshedModule = await import('./clientInstance');
    expect(refreshedModule.getClientInstanceId()).toBe(firstId);
  });

  /** Restores a lock token only when server ownership still matches the same user and tab. */
  it('reconciles stored lock proof with authoritative server state', async () => {
    const module = await import('./clientInstance');
    const ownedLock: ProcessMapLock = {
      projectId: 'project-1',
      mapId: 'map-1',
      lockToken: 'one-time-lock-token',
      clientInstanceId: 'client-1',
      holder: { id: 'user-1', email: 'owner@example.com', name: 'Owner' },
      acquiredAt: '',
      expiresAt: '',
    };
    module.rememberOwnedMapLock(ownedLock);
    const restored = module.reconcileStoredLockOwnership(
      { ...ownedLock, lockToken: '' },
      'project-1',
      'map-1',
      'user-1',
      'client-1',
    );
    expect(restored?.lockToken).toBe('one-time-lock-token');
    const rejected = module.reconcileStoredLockOwnership(
      { ...ownedLock, lockToken: '', clientInstanceId: 'client-2' },
      'project-1',
      'map-1',
      'user-1',
      'client-1',
    );
    expect(rejected?.lockToken).toBe('');
  });
});
