package com.processmap.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/** Issues and verifies short-lived access JWTs for API and STOMP authentication. */
@Service
public class JwtService {
    private final SecretKey key;
    private final String issuer;
    private final long accessTokenSeconds;

    /**
     * Creates the JWT service from externally supplied signing configuration.
     * @param secret HMAC secret of at least 32 bytes
     * @param issuer expected token issuer
     * @param accessTokenSeconds token lifetime
     */
    public JwtService(@Value("${processmap.jwt.secret}") String secret,
                      @Value("${processmap.jwt.issuer}") String issuer,
                      @Value("${processmap.jwt.access-token-seconds}") long accessTokenSeconds) {
        // 1. Derive the signing key without persisting or logging the secret.
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        // 2. Retain token policy values for issuance and validation.
        this.issuer = issuer;
        this.accessTokenSeconds = accessTokenSeconds;
    }

    /**
     * Issues a signed access token.
     * @param user authenticated user
     * @return compact JWT
     */
    public String issueAccessToken(AuthenticatedUser user) {
        // 1. Issue a token with metadata and return its compact value.
        return issueAccessTokenWithMetadata(user).token();
    }

    /**
     * Issues a signed access token together with persistence audit metadata.
     * @param user authenticated user
     * @return compact token, JTI, and expiration
     */
    public IssuedAccessToken issueAccessTokenWithMetadata(AuthenticatedUser user) {
        // 1. Establish immutable token timestamps and identifier.
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(accessTokenSeconds);
        String jti = UUID.randomUUID().toString();
        // 2. Sign the minimum identity claims required by protected endpoints.
        String token = Jwts.builder().issuer(issuer).subject(Long.toString(user.userId()))
                .id(jti).issuedAt(Date.from(now)).expiration(Date.from(expiresAt))
                .claim("sid", user.authSessionId()).claim("email", user.email()).claim("name", user.name())
                .signWith(key).compact();
        return new IssuedAccessToken(token, jti, expiresAt);
    }

    /**
     * Verifies a token and returns its authenticated identity.
     * @param token compact JWT
     * @return verified identity
     */
    public AuthenticatedUser parse(String token) {
        // 1. Verify the token and return its trusted identity.
        return parseVerified(token).user();
    }

    /**
     * Verifies a token and returns identity plus its immutable expiration.
     * @param token compact JWT
     * @return verified identity and expiration
     */
    public VerifiedAccessToken parseVerified(String token) {
        // 1. Verify signature, issuer, and temporal claims with JJWT.
        Claims claims = Jwts.parser().verifyWith(key).requireIssuer(issuer).build()
                .parseSignedClaims(token).getPayload();
        // 2. Convert trusted claims into the application principal and expiration metadata.
        AuthenticatedUser user = new AuthenticatedUser(Long.parseLong(claims.getSubject()), claims.get("sid", Long.class),
                claims.get("email", String.class), claims.get("name", String.class));
        return new VerifiedAccessToken(user, claims.getExpiration().toInstant());
    }

    /** Carries verified access-token identity and expiration metadata. */
    public record VerifiedAccessToken(AuthenticatedUser user, Instant expiresAt) {
    }

    /** Carries a newly issued access token and its persistence audit metadata. */
    public record IssuedAccessToken(String token, String jti, Instant expiresAt) {
    }
}
