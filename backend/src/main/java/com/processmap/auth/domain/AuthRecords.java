package com.processmap.auth.domain;

import java.time.LocalDateTime;

/** Groups persistence records used by authentication MyBatis statements. */
public final class AuthRecords {
    /** Prevents construction of the persistence namespace. */
    private AuthRecords() {
        // 1. Keep this type as a namespace only.
    }

    /** Represents an activated USR account linked to the internal ProcessMap user identifier. */
    public record UserRecord(long userId, String usrUid, String email, String userName, String passwordHash,
                             String userStatusCode, String defaultProjectId) {
        /** Keeps legacy tests and callers source-compatible while USR linking is introduced. */
        public UserRecord(long userId, String email, String userName, String passwordHash,
                          String userStatusCode) {
            this(userId, null, email, userName, passwordHash, userStatusCode, null);
        }
    }

    /** Represents a USR account before or after ProcessMap activation. */
    public record UsrAccountRecord(String usrUid, String email, String userName, String passwordHash,
                                   String defaultProjectId, Long userId, String userStatusCode) {
    }

    /** Represents the refresh grant resolved from a token hash. */
    public record RefreshGrant(long refreshTokenId, long authSessionId, long userId, String email,
                               String userName, LocalDateTime expiresAt, LocalDateTime usedAt,
                               LocalDateTime revokedAt, int rotationNo, LocalDateTime sessionRefreshExpiresAt) {
    }
}
