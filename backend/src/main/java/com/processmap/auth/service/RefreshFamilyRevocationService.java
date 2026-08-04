package com.processmap.auth.service;

import java.time.LocalDateTime;

/** Persists refresh-family compromise revocation independently of a failing refresh transaction. */
public interface RefreshFamilyRevocationService {

    /** Revokes every refresh grant in the authentication session in an independent transaction. */
    void revokeForReuse(long authSessionId, LocalDateTime revokedAt);
}
