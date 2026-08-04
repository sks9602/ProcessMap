package com.processmap.auth.service.impl;

import com.processmap.auth.mapper.AuthMapper;
import com.processmap.auth.service.AuthSessionStatusService;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implements read-through authentication-session status checks. */
@Service
public class AuthSessionStatusServiceImpl implements AuthSessionStatusService {
    private final AuthMapper mapper;

    /** Creates the authentication-session status service. */
    public AuthSessionStatusServiceImpl(AuthMapper mapper) {
        // 1. Retain the authentication persistence gateway.
        this.mapper = mapper;
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public boolean isActive(long userId, long authSessionId, Instant now) {
        // 1. Query the matching unrevoked, unexpired session for the active user.
        return mapper.countActiveAuthSession(authSessionId, userId, LocalDateTime.ofInstant(now, ZoneOffset.UTC)) == 1;
    }
}
