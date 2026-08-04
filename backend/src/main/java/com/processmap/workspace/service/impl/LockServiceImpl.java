package com.processmap.workspace.service.impl;

import com.processmap.exception.ApiException;
import com.processmap.event.ProjectEventService;
import com.processmap.project.dto.ProjectModels.MemberResponse;
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import com.processmap.workspace.domain.LockRecord;
import com.processmap.workspace.dto.LockModels.ForceUnlockRequest;
import com.processmap.workspace.dto.LockModels.LockRequest;
import com.processmap.workspace.dto.LockModels.LockResponse;
import com.processmap.workspace.mapper.LockMapper;
import com.processmap.workspace.service.LockService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implements database-backed exclusive Process Map edit leases. */
@Service
public class LockServiceImpl implements LockService {
    private final LockMapper mapper;
    private final ProjectService projectService;
    private final ProjectEventService eventService;
    private final int leaseSeconds;
    private final int renewSeconds;

    /** Creates the lease-lock service. */
    public LockServiceImpl(LockMapper mapper, ProjectService projectService, ProjectEventService eventService,
                           @Value("${processmap.lock.lease-seconds}") int leaseSeconds,
                           @Value("${processmap.lock.renew-seconds}") int renewSeconds) {
        // 1. Retain persistence, authorization, and fixed lease policy.
        this.mapper = mapper;
        this.projectService = projectService;
        this.eventService = eventService;
        this.leaseSeconds = leaseSeconds;
        this.renewSeconds = renewSeconds;
        // 2. Enforce positive lease timing when database CHECK constraints are unavailable.
        if (leaseSeconds <= 0 || renewSeconds <= 0 || renewSeconds >= leaseSeconds) {
            throw new IllegalArgumentException("Lock timing must be positive and renew must precede lease expiry");
        }
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public LockResponse get(AuthenticatedUser user, String projectId, String mapKey) {
        // 1. Require project visibility before exposing holder identity.
        projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN", "VIEWER");
        // 2. Query current lock state within the path project.
        long processMapId = resolve(projectId, mapKey);
        // 2. Query the active lease for the resolved Process Map.
        LockRecord lock = mapper.selectLock(projectId, processMapId);
        validateLockState(lock);
        // 3. Hide expired leases as unlocked.
        if (lock == null || !lock.leaseExpiresAt().isAfter(now())) return null;
        return toResponse(lock, mapKey, null);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public LockResponse acquire(AuthenticatedUser user, String projectId, String mapKey, LockRequest request) {
        // 1. Require edit membership and verify the map belongs to the path project.
        MemberResponse member = projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN");
        long processMapId = resolve(projectId, mapKey);
        // 3. Verify the resolved Process Map still belongs to the path project.
        if (mapper.countProcessMap(projectId, processMapId) != 1) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROCESS_MAP_NOT_FOUND", "Process Map을 찾을 수 없습니다.");
        }
        LocalDateTime now = now();
        // 2. Audit and remove an expired predecessor before acquisition.
        LockRecord previous = mapper.selectLockForUpdate(projectId, processMapId);
        validateLockState(previous);
        if (previous != null && !previous.leaseExpiresAt().isAfter(now)) {
            // 3. Record the expired holder for audit before deleting its lease.
            mapper.insertLockAudit(processMapId, previous.holderUserId(), previous.holderProjectMemberId(), "EXPIRE",
                    previous.clientInstanceId(), previous.leaseExpiresAt());
            // 4. Delete the expired lock so a new holder can acquire it.
            mapper.deleteExpiredLock(processMapId, now);
        }
        // 5. Generate a replacement ownership proof and lease horizon.
        String token = UUID.randomUUID() + "." + UUID.randomUUID();
        LocalDateTime expiresAt = now.plusSeconds(leaseSeconds);
        if (previous != null && previous.leaseExpiresAt().isAfter(now)) {
            // 6. Recover only a lock held by the same authenticated account session after browser refresh.
            if (previous.holderUserId() != user.userId()
                    || previous.holderAuthSessionId() != user.authSessionId()
                    || !previous.clientInstanceId().equals(request.clientInstanceId())) {
                throw new ApiException(HttpStatus.LOCKED, "PROCESS_MAP_LOCKED", "다른 사용자가 Process Map을 편집 중입니다.");
            }
            // 7. Rotate the token while retaining the same refreshed browser-tab identity.
            int recovered = mapper.recoverOwnedLock(processMapId, user.userId(), user.authSessionId(), hash(token),
                    request.clientInstanceId(), now, expiresAt);
            if (recovered != 1) {
                throw new ApiException(HttpStatus.LOCKED, "LOCK_OWNERSHIP_LOST", "편집 잠금 복원 중 소유권이 변경되었습니다.");
            }
            // 8. Persist the recovery audit without revealing the new token.
            mapper.insertLockAudit(processMapId, user.userId(), member.memberId(), "RECOVER",
                    request.clientInstanceId(), expiresAt);
            // 9. Broadcast the refreshed holder and lease state to the project room.
            eventService.record(projectId, "PROCESS_MAP_LOCK_ACQUIRED", mapKey, user,
                    Map.of("holderUserId", user.userId(), "leaseExpiresAt", expiresAt.toString()));
            // 10. Reload the recovered lease and return its rotated token only to the authenticated session.
            LockRecord recoveredLock = mapper.selectLock(projectId, processMapId);
            return toResponse(recoveredLock, mapKey, token);
        }
        // 6. Insert the lease only when no competing active row exists.
        int inserted = mapper.insertLock(processMapId, user.userId(), member.memberId(), user.authSessionId(),
                hash(token), request.clientInstanceId(), now, expiresAt);
        if (inserted != 1) throw new ApiException(HttpStatus.LOCKED, "PROCESS_MAP_LOCKED", "다른 사용자가 Process Map을 편집 중입니다.");
        // 7. Persist an auditable acquisition record.
        mapper.insertLockAudit(processMapId, user.userId(), member.memberId(), "ACQUIRE", request.clientInstanceId(), expiresAt);
        // 8. Persist and queue the committed acquisition event for the project room.
        eventService.record(projectId, "PROCESS_MAP_LOCK_ACQUIRED", mapKey, user,
                Map.of("holderUserId", user.userId(), "leaseExpiresAt", expiresAt.toString()));
        // 9. Reload the acquired lease and return its plaintext token only once.
        LockRecord acquiredLock = mapper.selectLock(projectId, processMapId);
        return toResponse(acquiredLock, mapKey, token);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public LockResponse renew(AuthenticatedUser user, String projectId, String mapKey, String token, LockRequest request) {
        // 1. Require edit membership before accepting a heartbeat.
        projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN");
        long processMapId = resolve(projectId, mapKey);
        LocalDateTime now = now();
        // 2. Renew only a live lease matching user, session, client instance, and token.
        int affected = mapper.renewLock(processMapId, user.userId(), user.authSessionId(), hash(token),
                request.clientInstanceId(), now, now.plusSeconds(leaseSeconds));
        if (affected != 1) throw new ApiException(HttpStatus.LOCKED, "LOCK_OWNERSHIP_LOST", "편집 잠금이 만료되었거나 소유권이 변경되었습니다.");
        // 3. Return refreshed holder and expiration state without repeating the token.
        return toResponse(mapper.selectLock(projectId, processMapId), mapKey, null);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void unlock(AuthenticatedUser user, String projectId, String mapKey, String token, LockRequest request) {
        // 1. Require edit membership and load the current holder for audit.
        MemberResponse member = projectService.requireRole(user.userId(), projectId, "OWNER", "ADMIN");
        long processMapId = resolve(projectId, mapKey);
        // 2. Lock the current lease row before validating ownership and deletion.
        LockRecord lock = mapper.selectLockForUpdate(projectId, processMapId);
        validateLockState(lock);
        LocalDateTime now = now();
        // 2. Delete only a live caller-owned lock with every ownership factor matching.
        int affected = mapper.deleteOwnedLock(processMapId, user.userId(), user.authSessionId(), hash(token),
                request.clientInstanceId(), now);
        if (affected != 1) throw new ApiException(HttpStatus.LOCKED, "LOCK_OWNERSHIP_LOST", "편집 잠금을 해제할 수 없습니다.");
        // 3. Record normal release after successful deletion.
        mapper.insertLockAudit(processMapId, user.userId(), member.memberId(), "RELEASE", request.clientInstanceId(),
                lock == null ? null : lock.leaseExpiresAt());
        // 4. Persist and queue the committed release event for the project room.
        eventService.record(projectId, "PROCESS_MAP_LOCK_RELEASED", mapKey, user, Map.of());
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void forceUnlock(AuthenticatedUser user, String projectId, String mapKey, ForceUnlockRequest request) {
        // 1. Restrict takeover to the active project owner.
        projectService.requireRole(user.userId(), projectId, "OWNER");
        long processMapId = resolve(projectId, mapKey);
        // 2. Load the path-scoped holder and reject an already unlocked map.
        LockRecord lock = mapper.selectLockForUpdate(projectId, processMapId);
        if (lock == null) throw new ApiException(HttpStatus.NOT_FOUND, "LOCK_NOT_FOUND", "편집 잠금이 없습니다.");
        validateLockState(lock);
        // 3. Record a takeover audit before removing the live lock.
        mapper.insertLockAudit(processMapId, lock.holderUserId(), lock.holderProjectMemberId(), "TAKEOVER",
                lock.clientInstanceId(), lock.leaseExpiresAt());
        // 4. Remove the live lock after its holder state has been audited.
        int deleted = mapper.deleteLockConditionally(processMapId, lock.holderUserId(), lock.holderAuthSessionId(),
                lock.leaseTokenHash(), lock.lockVersionNo());
        if (deleted != 1) {
            throw new ApiException(HttpStatus.CONFLICT, "LOCK_CHANGED", "편집 잠금이 변경되어 강제 해제하지 못했습니다.");
        }
        // 5. Persist the mandatory reason in the durable project event payload.
        eventService.record(projectId, "PROCESS_MAP_LOCK_FORCE_RELEASED", mapKey, user,
                Map.of("previousHolderUserId", lock.holderUserId(), "reason", request.reason()));
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public void requireOwnedLock(AuthenticatedUser user, String projectId, String mapKey, String token,
                                 String clientInstanceId) {
        // 1. Resolve the frontend map key within the authorized project.
        long processMapId = resolve(projectId, mapKey);
        // 2. Query one live lock matching every ownership factor and the token digest.
        int matches = mapper.countOwnedLock(projectId, processMapId, user.userId(), user.authSessionId(), hash(token),
                clientInstanceId, now());
        // 3. Reject missing, expired, or mismatched ownership.
        if (matches != 1) {
            throw new ApiException(HttpStatus.LOCKED, "LOCK_REQUIRED", "유효한 편집 잠금이 필요합니다.");
        }
    }

    /** Resolves a frontend map key without allowing cross-project identifiers. */
    private long resolve(String projectId, String mapKey) {
        // 1. Query the internal identifier by project and stable frontend key.
        Long processMapId = mapper.selectProcessMapIdByKey(projectId, mapKey);
        // 2. Hide missing and cross-project maps behind the same response.
        if (processMapId == null) throw new ApiException(HttpStatus.NOT_FOUND, "PROCESS_MAP_NOT_FOUND", "Process Map을 찾을 수 없습니다.");
        return processMapId;
    }

    /** Converts a lock record to its public holder response. */
    private LockResponse toResponse(LockRecord record, String mapKey, String token) {
        // 1. Return public holder details and optional one-time token.
        validateLockState(record);
        return new LockResponse(record.processMapId(), record.projectId(), mapKey,
                record.holderUserId(), record.holderName(), record.holderEmail(), record.clientInstanceId(),
                record.acquiredAt(), record.leaseExpiresAt(), record.lockVersionNo(), token, renewSeconds);
    }

    /** Validates persisted lease chronology and version before domain use. */
    private void validateLockState(LockRecord record) {
        // 1. Permit absent locks and reject states the MariaDB 10.1 schema cannot enforce.
        if (record != null && (record.lockVersionNo() < 0 || record.acquiredAt() == null
                || record.leaseExpiresAt() == null || !record.acquiredAt().isBefore(record.leaseExpiresAt()))) {
            throw new IllegalStateException("Persisted lock state violates lease invariants");
        }
    }

    /** Returns the UTC lease clock. */
    private LocalDateTime now() {
        // 1. Use one UTC timeline for database lease comparisons.
        return LocalDateTime.now(ZoneOffset.UTC);
    }

    /** Returns a stable non-reversible lease-token digest. */
    private String hash(String value) {
        // 1. Hash the high-entropy lease token for equality lookup.
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            // 2. Convert an impossible JDK configuration failure into an application failure.
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
