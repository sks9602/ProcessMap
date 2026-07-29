package com.processmap.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.processmap.exception.ApiException;
import com.processmap.auth.service.AuthSessionStatusService;
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import com.processmap.security.JwtService;
import com.processmap.security.JwtService.VerifiedAccessToken;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;

/** Verifies session-based authorization of simple-broker outbound project events. */
class WebSocketConfigTest {
    private final JwtService jwtService = mock(JwtService.class);
    private final ProjectService projectService = mock(ProjectService.class);
    private final AuthSessionStatusService authSessionStatusService = mock(AuthSessionStatusService.class);
    private final AuthenticatedUser user = new AuthenticatedUser(7, 8, "member@example.com", "Member");
    private WebSocketConfig config;

    /** Creates a configuration under test with isolated authorization collaborators. */
    @BeforeEach
    void setUp() {
        // 1. Create the configuration and define one valid access token.
        config = new WebSocketConfig(jwtService, projectService, authSessionStatusService,
                List.of("http://localhost:5173"));
        when(jwtService.parseVerified("token")).thenReturn(new VerifiedAccessToken(user, Instant.now().plusSeconds(60)));
        when(authSessionStatusService.isActive(org.mockito.ArgumentMatchers.eq(7L),
                org.mockito.ArgumentMatchers.eq(8L), org.mockito.ArgumentMatchers.any(Instant.class))).thenReturn(true);
    }

    /** Allows a broker event for a currently active project member. */
    @Test
    void allowsCurrentMemberOutboundEvent() {
        // 1. Register the authenticated WebSocket session during CONNECT.
        config.authenticate(connect("session-1"));
        // 2. Authorize by broker session id even though the MESSAGE frame has no principal.
        assertThat(config.authorizeOutbound(message("session-1", "/topic/projects/42"))).isTrue();
        // 3. Verify current membership was queried immediately before delivery.
        verify(projectService).requireRole(7, "42", "OWNER", "ADMIN", "VIEWER");
    }

    /** Drops a broker event after the subscribed participant loses membership. */
    @Test
    void blocksRemovedMemberOutboundEvent() {
        // 1. Register the session before membership is removed.
        config.authenticate(connect("session-2"));
        doThrow(new ApiException(HttpStatus.FORBIDDEN, "PROJECT_FORBIDDEN", "forbidden"))
                .when(projectService).requireRole(7, "42", "OWNER", "ADMIN", "VIEWER");
        // 2. Verify delivery is suppressed using the current membership result.
        assertThat(config.authorizeOutbound(message("session-2", "/topic/projects/42"))).isFalse();
    }

    /** Drops outbound events when the persisted authentication session was revoked. */
    @Test
    void blocksRevokedAuthenticationSession() {
        // 1. Register the session and then report it revoked from persistence.
        config.authenticate(connect("session-3"));
        when(authSessionStatusService.isActive(org.mockito.ArgumentMatchers.eq(7L),
                org.mockito.ArgumentMatchers.eq(8L), org.mockito.ArgumentMatchers.any(Instant.class))).thenReturn(false);
        // 2. Verify the broker event is dropped before project membership lookup.
        assertThat(config.authorizeOutbound(message("session-3", "/topic/projects/42"))).isFalse();
    }

    /** Drops outbound events when the CONNECT access token has expired. */
    @Test
    void blocksExpiredAccessToken() {
        // 1. Register a token whose expiration is already in the past.
        when(jwtService.parseVerified("token")).thenReturn(new VerifiedAccessToken(user, Instant.now().minusSeconds(1)));
        config.authenticate(connect("session-4"));
        // 2. Verify local expiration rejects the event without trusting the stale principal.
        assertThat(config.authorizeOutbound(message("session-4", "/topic/projects/42"))).isFalse();
    }

    /** Creates one authenticated CONNECT frame accessor. */
    private StompHeaderAccessor connect(String sessionId) {
        // 1. Supply the native Bearer header and broker session identifier.
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setSessionId(sessionId);
        accessor.setNativeHeader("Authorization", List.of("Bearer token").getFirst());
        return accessor;
    }

    /** Creates one simple-broker outbound MESSAGE frame accessor. */
    private StompHeaderAccessor message(String sessionId, String destination) {
        // 1. Deliberately omit Principal to reproduce real simple-broker delivery headers.
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.MESSAGE);
        accessor.setSessionId(sessionId);
        accessor.setDestination(destination);
        return accessor;
    }
}
