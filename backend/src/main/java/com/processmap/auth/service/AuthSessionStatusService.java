package com.processmap.auth.service;

import java.time.Instant;

/** Declares current authentication-session status checks for long-lived transports. */
public interface AuthSessionStatusService {
    /** @return whether the user session remains active at the supplied instant */
    boolean isActive(long userId, long authSessionId, Instant now);
}
