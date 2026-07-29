package com.processmap.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Authenticates HTTP requests carrying a valid Bearer access token. */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final JwtService jwtService;

    /** Creates the request filter. */
    public JwtAuthenticationFilter(JwtService jwtService) {
        // 1. Retain the verifier through constructor injection.
        this.jwtService = jwtService;
    }

    /** {@inheritDoc} */
    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        // 1. Extract a Bearer token without treating malformed authorization as authenticated.
        String authorization = request.getHeader("Authorization");
        if (authorization != null && authorization.startsWith("Bearer ")) {
            try {
                // 2. Verify the token and populate a request-scoped principal.
                AuthenticatedUser user = jwtService.parse(authorization.substring(7));
                SecurityContextHolder.getContext().setAuthentication(
                        new UsernamePasswordAuthenticationToken(user, null, List.of()));
            } catch (RuntimeException ignored) {
                // 3. Leave invalid tokens unauthenticated for the security entry point.
                SecurityContextHolder.clearContext();
            }
        }
        // 4. Continue through the configured authorization chain.
        filterChain.doFilter(request, response);
    }
}
