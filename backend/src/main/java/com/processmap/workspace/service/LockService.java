package com.processmap.workspace.service;

import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.dto.LockModels.ForceUnlockRequest;
import com.processmap.workspace.dto.LockModels.LockRequest;
import com.processmap.workspace.dto.LockModels.LockResponse;

/** Declares Process Map exclusive lease-lock use cases. */
public interface LockService {
    /** @return current active lock or null */ LockResponse get(AuthenticatedUser user, String projectId, String mapKey);
    /** @return newly acquired lock and one-time token */ LockResponse acquire(AuthenticatedUser user, String projectId, String mapKey, LockRequest request);
    /** @return renewed lock */ LockResponse renew(AuthenticatedUser user, String projectId, String mapKey, String token, LockRequest request);
    /** Releases a caller-owned lock. */ void unlock(AuthenticatedUser user, String projectId, String mapKey, String token, LockRequest request);
    /** Force-releases a lock as project owner. */ void forceUnlock(AuthenticatedUser user, String projectId, String mapKey, ForceUnlockRequest request);
    /** Verifies a valid caller-owned lock before map persistence. */ void requireOwnedLock(AuthenticatedUser user, String projectId, String mapKey, String token, String clientInstanceId);
}
