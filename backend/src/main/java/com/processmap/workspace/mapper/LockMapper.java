package com.processmap.workspace.mapper;

import com.processmap.workspace.domain.LockRecord;
import java.time.LocalDateTime;
import org.apache.ibatis.annotations.Param;

/** Defines atomic persistence operations for Process Map edit leases. */
public interface LockMapper {
    /** @return active or expired lock record */ LockRecord selectLock(@Param("projectId") String projectId, @Param("processMapId") long processMapId);
    /** @return lock record held for update or null */ LockRecord selectLockForUpdate(@Param("projectId") String projectId,
                                                                                     @Param("processMapId") long processMapId);
    /** @return process map count within project */ int countProcessMap(@Param("projectId") String projectId, @Param("processMapId") long processMapId);
    /** @return internal Process Map identifier by frontend key */ Long selectProcessMapIdByKey(@Param("projectId") String projectId, @Param("mapKey") String mapKey);
    /** @return matching live caller-owned lock count */ int countOwnedLock(@Param("projectId") String projectId,
            @Param("processMapId") long processMapId, @Param("holderUserId") long holderUserId,
            @Param("holderAuthSessionId") long holderAuthSessionId, @Param("tokenHash") String tokenHash,
            @Param("clientInstanceId") String clientInstanceId, @Param("now") LocalDateTime now);
    /** @return removed expired row count */ int deleteExpiredLock(@Param("processMapId") long processMapId, @Param("now") LocalDateTime now);
    /** @return inserted row count */ int insertLock(@Param("processMapId") long processMapId, @Param("holderUserId") long holderUserId,
            @Param("holderProjectMemberId") long holderProjectMemberId, @Param("holderAuthSessionId") long holderAuthSessionId,
            @Param("tokenHash") String tokenHash, @Param("clientInstanceId") String clientInstanceId,
            @Param("now") LocalDateTime now, @Param("expiresAt") LocalDateTime expiresAt);
    /** @return recovered same-session lock row count */ int recoverOwnedLock(@Param("processMapId") long processMapId,
            @Param("holderUserId") long holderUserId, @Param("holderAuthSessionId") long holderAuthSessionId,
            @Param("tokenHash") String tokenHash, @Param("clientInstanceId") String clientInstanceId,
            @Param("now") LocalDateTime now, @Param("expiresAt") LocalDateTime expiresAt);
    /** @return renewed row count */ int renewLock(@Param("processMapId") long processMapId, @Param("holderUserId") long holderUserId,
            @Param("holderAuthSessionId") long holderAuthSessionId, @Param("tokenHash") String tokenHash,
            @Param("clientInstanceId") String clientInstanceId, @Param("now") LocalDateTime now,
            @Param("expiresAt") LocalDateTime expiresAt);
    /** @return released row count */ int deleteOwnedLock(@Param("processMapId") long processMapId, @Param("holderUserId") long holderUserId,
            @Param("holderAuthSessionId") long holderAuthSessionId, @Param("tokenHash") String tokenHash,
            @Param("clientInstanceId") String clientInstanceId, @Param("now") LocalDateTime now);
    /** @return force-released row count */ int deleteLockConditionally(@Param("processMapId") long processMapId,
            @Param("holderUserId") long holderUserId, @Param("holderAuthSessionId") long holderAuthSessionId,
            @Param("tokenHash") String tokenHash, @Param("lockVersionNo") long lockVersionNo);
    /** @return inserted audit row count */ int insertLockAudit(@Param("processMapId") long processMapId,
            @Param("holderUserId") Long holderUserId, @Param("holderProjectMemberId") Long holderProjectMemberId,
            @Param("eventCode") String eventCode, @Param("clientInstanceId") String clientInstanceId,
            @Param("leaseExpiresAt") LocalDateTime leaseExpiresAt);
}
