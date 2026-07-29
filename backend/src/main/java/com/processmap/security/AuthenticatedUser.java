package com.processmap.security;

/** Represents the verified user identity propagated through Spring Security. */
public record AuthenticatedUser(long userId, long authSessionId, String email, String name) {
}
