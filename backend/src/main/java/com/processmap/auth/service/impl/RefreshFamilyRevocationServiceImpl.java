package com.processmap.auth.service.impl;

import com.processmap.auth.mapper.AuthMapper;
import com.processmap.auth.service.RefreshFamilyRevocationService;
import java.time.LocalDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Implements durable refresh-family revocation for token-reuse detection. */
@Service
public class RefreshFamilyRevocationServiceImpl implements RefreshFamilyRevocationService {
    private final AuthMapper mapper;

    /** Creates the independent refresh-family revocation service. */
    public RefreshFamilyRevocationServiceImpl(AuthMapper mapper) {
        // 1. Retain the authentication persistence gateway.
        this.mapper = mapper;
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void revokeForReuse(long authSessionId, LocalDateTime revokedAt) {
        // 1. Revoke the complete compromised session family in a transaction that survives caller rollback.
        mapper.revokeSession(authSessionId, "REFRESH_REUSE", revokedAt);
    }
}
