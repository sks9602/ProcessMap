package com.processmap.workspace.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

/** Groups immutable Process Map lease-lock API contracts. */
public final class LockModels {
    /** Prevents construction of the contract namespace. */
    private LockModels() {
        // 1. Keep this type as a namespace only.
    }

    /** Carries the browser instance that owns a lease. */
    public record LockRequest(@NotBlank @Size(max = 100) String clientInstanceId) {
    }

    /** Carries the auditable owner reason for forcibly releasing a lease. */
    public record ForceUnlockRequest(@NotBlank @Size(max = 500) String reason) {
    }

    /** Returns holder identity and lease state; token is present only after successful acquisition. */
    public record LockResponse(long processMapId, String projectId, String mapId,
                               long holderUserId, String holderName, String holderEmail,
                               String clientInstanceId, LocalDateTime acquiredAt, LocalDateTime leaseExpiresAt, long version,
                               String lockToken, int renewAfterSeconds) {
    }
}
