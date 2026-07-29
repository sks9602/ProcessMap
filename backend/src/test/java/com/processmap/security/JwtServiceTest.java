package com.processmap.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Verifies signed access tokens preserve the authenticated user and session identity. */
class JwtServiceTest {
    /** Creates the stateless JWT test fixture. */
    JwtServiceTest() {
        // 1. No shared mutable fixture is required.
    }

    /** Round-trips a signed principal through compact token parsing. */
    @Test
    void issuesAndParsesAuthenticatedSession() {
        // 1. Create a service with a test-only HMAC secret and principal.
        JwtService service = new JwtService("01234567890123456789012345678901", "processmap-test", 300);
        AuthenticatedUser expected = new AuthenticatedUser(11L, 27L, "user@example.com", "Tester");
        // 2. Issue and verify the compact token.
        AuthenticatedUser actual = service.parse(service.issueAccessToken(expected));
        // 3. Confirm user and authentication-session identity are preserved.
        assertThat(actual).isEqualTo(expected);
    }
}
