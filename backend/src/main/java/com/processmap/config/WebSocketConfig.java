package com.processmap.config;

import com.processmap.exception.ApiException;
import com.processmap.auth.service.AuthSessionStatusService;
import com.processmap.project.service.ProjectService;
import com.processmap.security.AuthenticatedUser;
import com.processmap.security.JwtService;
import com.processmap.security.JwtService.VerifiedAccessToken;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/** Configures authenticated STOMP project rooms without chat commands. */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    private static final Pattern PROJECT_TOPIC = Pattern.compile("^/topic/projects/([A-Za-z0-9_-]{1,50})$");
    private final JwtService jwtService;
    private final ProjectService projectService;
    private final AuthSessionStatusService authSessionStatusService;
    private final List<String> allowedOrigins;
    private final Map<String, VerifiedAccessToken> sessionPrincipals = new ConcurrentHashMap<>();

    /** Creates the STOMP configuration. */
    public WebSocketConfig(JwtService jwtService, ProjectService projectService,
                           AuthSessionStatusService authSessionStatusService,
                           @Value("${processmap.cors.allowed-origins}") List<String> allowedOrigins) {
        // 1. Retain token verification and project authorization services.
        this.jwtService = jwtService;
        this.projectService = projectService;
        this.authSessionStatusService = authSessionStatusService;
        this.allowedOrigins = allowedOrigins;
    }

    /** {@inheritDoc} */
    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // 1. Expose the native WebSocket handshake endpoint.
        registry.addEndpoint("/ws").setAllowedOrigins(allowedOrigins.toArray(String[]::new));
    }

    /** {@inheritDoc} */
    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // 1. Enable project event topics and personal error queues.
        registry.enableSimpleBroker("/topic", "/queue");
        // 2. Reserve application destinations for future non-chat commands.
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    /** {@inheritDoc} */
    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        // 1. Authenticate CONNECT and authorize each project-room SUBSCRIBE independently.
        registration.interceptors(new ChannelInterceptor() {
            /** {@inheritDoc} */
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                // 1. Decode the STOMP command and native headers.
                StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor == null) return message;
                if (StompCommand.CONNECT.equals(accessor.getCommand())) authenticate(accessor);
                if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) authorizeSubscription(accessor);
                if (StompCommand.SEND.equals(accessor.getCommand()) && !authorizeCurrentSession(accessor)) {
                    throw new IllegalArgumentException("STOMP authentication session is no longer active");
                }
                if (StompCommand.DISCONNECT.equals(accessor.getCommand())) unregister(accessor);
                // 2. Forward only authenticated and authorized messages.
                return message;
            }
        });
    }

    /** {@inheritDoc} */
    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        // 1. Revalidate active project membership for every outbound project event.
        registration.interceptors(new ChannelInterceptor() {
            /** {@inheritDoc} */
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                // 1. Decode the outbound destination and principal headers.
                StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor == null || !StompCommand.MESSAGE.equals(accessor.getCommand())) return message;
                // 2. Drop project events when membership was removed after subscription.
                return authorizeOutbound(accessor) ? message : null;
            }
        });
    }

    /** Verifies the Bearer token supplied in the STOMP CONNECT frame. */
    void authenticate(StompHeaderAccessor accessor) {
        // 1. Require exactly one Bearer authorization header.
        List<String> values = accessor.getNativeHeader("Authorization");
        if (values == null || values.isEmpty() || !values.getFirst().startsWith("Bearer ")) {
            throw new IllegalArgumentException("STOMP authentication is required");
        }
        // 2. Verify the access token and establish the WebSocket principal.
        VerifiedAccessToken verified = jwtService.parseVerified(values.getFirst().substring(7));
        AuthenticatedUser user = verified.user();
        accessor.setUser(new UsernamePasswordAuthenticationToken(user, null, List.of()));
        // 3. Retain the authenticated principal by WebSocket session for broker outbound frames.
        if (accessor.getSessionId() != null) sessionPrincipals.put(accessor.getSessionId(), verified);
    }

    /** Allows subscriptions only to a project where the principal is an active member. */
    private void authorizeSubscription(StompHeaderAccessor accessor) {
        // 1. Reject unrecognized topics and missing authenticated principals.
        Matcher matcher = PROJECT_TOPIC.matcher(accessor.getDestination() == null ? "" : accessor.getDestination());
        if (!matcher.matches() || !(accessor.getUser() instanceof UsernamePasswordAuthenticationToken authentication)
                || !(authentication.getPrincipal() instanceof AuthenticatedUser user)) {
            throw new IllegalArgumentException("Project topic subscription is not allowed");
        }
        // 2. Require any active project role before accepting the subscription.
        projectService.requireRole(user.userId(), matcher.group(1), "OWNER", "ADMIN", "VIEWER");
    }

    /** Revalidates membership immediately before a project event reaches a subscriber. */
    boolean authorizeOutbound(StompHeaderAccessor accessor) {
        // 1. Ignore destinations outside the protected project topic namespace.
        Matcher matcher = PROJECT_TOPIC.matcher(accessor.getDestination() == null ? "" : accessor.getDestination());
        if (!matcher.matches()) return true;
        if (!authorizeCurrentSession(accessor)) return false;
        AuthenticatedUser user = sessionPrincipals.get(accessor.getSessionId()).user();
        try {
            // 2. Query the current active membership instead of trusting subscription-time state.
            projectService.requireRole(user.userId(), matcher.group(1), "OWNER", "ADMIN", "VIEWER");
            return true;
        } catch (ApiException exception) {
            // 3. Suppress delivery when the participant no longer has project access.
            return false;
        }
    }

    /** Revalidates token expiration and persisted authentication-session status. */
    boolean authorizeCurrentSession(StompHeaderAccessor accessor) {
        // 1. Resolve the verified CONNECT token by broker session identifier.
        String sessionId = accessor.getSessionId();
        VerifiedAccessToken verified = sessionId == null ? null : sessionPrincipals.get(sessionId);
        Instant now = Instant.now();
        if (verified == null || !verified.expiresAt().isAfter(now)) {
            if (sessionId != null) sessionPrincipals.remove(sessionId);
            return false;
        }
        // 2. Query the current persisted authentication session on every SEND and outbound MESSAGE.
        if (!authSessionStatusService.isActive(verified.user().userId(), verified.user().authSessionId(), now)) {
            sessionPrincipals.remove(sessionId);
            return false;
        }
        // 3. Retain the registry entry only while both JWT and database session are active.
        return true;
    }

    /** Removes the disconnected WebSocket session from the authorization registry. */
    void unregister(StompHeaderAccessor accessor) {
        // 1. Remove only the principal associated with the disconnected broker session.
        if (accessor.getSessionId() != null) sessionPrincipals.remove(accessor.getSessionId());
    }
}
