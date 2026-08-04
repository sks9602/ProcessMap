package com.processmap.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.processmap.exception.ApiError;
import com.processmap.security.JwtAuthenticationFilter;
import com.processmap.security.Sha256PasswordEncoder;
import jakarta.servlet.http.HttpServletResponse;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/** Configures stateless JWT authorization, USR password hashing, and explicit browser origins. */
@Configuration
public class SecurityConfig {
    private final JwtAuthenticationFilter jwtFilter;
    private final List<String> allowedOrigins;
    private final ObjectMapper objectMapper;

    /** Creates the security configuration. */
    public SecurityConfig(JwtAuthenticationFilter jwtFilter,
                          @Value("${processmap.cors.allowed-origins}") List<String> allowedOrigins,
                          ObjectMapper objectMapper) {
        // 1. Retain the JWT filter and deployment-specific CORS allowlist.
        this.jwtFilter = jwtFilter;
        this.allowedOrigins = allowedOrigins;
        this.objectMapper = objectMapper;
    }

    /** @return encoder compatible with the unsalted SHA-256 USR.PWD policy */
    @Bean
    public PasswordEncoder passwordEncoder() {
        // 1. Use the enterprise USR.PWD lowercase SHA-256 hexadecimal policy.
        return new Sha256PasswordEncoder();
    }

    /** @return configured HTTP security chain */
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        // 1. Disable server sessions and form mechanisms not used by the JSON API.
        http.csrf(csrf -> csrf.disable()).cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/auth/login", "/api/auth/signup", "/api/auth/refresh",
                                "/ws/**").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, exception) ->
                                writeSecurityError(response, 401, "AUTHENTICATION_REQUIRED", "로그인이 필요합니다."))
                        .accessDeniedHandler((request, response, exception) ->
                                writeSecurityError(response, 403, "ACCESS_DENIED", "접근 권한이 없습니다.")))
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
        // 2. Return the immutable filter chain.
        return http.build();
    }

    /** @return URL-based CORS configuration */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        // 1. Restrict browser credentials to configured first-party origins.
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(allowedOrigins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "If-Match", "X-Lock-Token"));
        configuration.setAllowCredentials(true);
        // 2. Apply the policy to all API and handshake paths.
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /** Writes the same JSON error envelope used by REST exception handling. */
    private void writeSecurityError(HttpServletResponse response, int status, String code, String message)
            throws java.io.IOException {
        // 1. Set the security response status and JSON content type.
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        // 2. Serialize a safe error without internal authentication details.
        objectMapper.writeValue(response.getWriter(), new ApiError(code, message, List.of(), OffsetDateTime.now()));
    }
}
