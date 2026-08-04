package com.processmap.workspace.domain;

import java.time.LocalDateTime;

/** Represents a Process Map lock joined to its holder identity and owning project. */
public record LockRecord(long processMapId, String projectId, long holderUserId, long holderProjectMemberId,
                         long holderAuthSessionId, String holderName, String holderEmail,
                         String leaseTokenHash, String clientInstanceId, LocalDateTime acquiredAt,
                         LocalDateTime leaseExpiresAt, long lockVersionNo) {
}
