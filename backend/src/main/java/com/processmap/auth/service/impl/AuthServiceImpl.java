package com.processmap.auth.service.impl;

import com.processmap.auth.domain.AuthRecords.RefreshGrant;
import com.processmap.auth.domain.AuthRecords.UserRecord;
import com.processmap.auth.domain.AuthRecords.UsrAccountRecord;
import com.processmap.auth.dto.AuthModels.AuthResponse;
import com.processmap.auth.dto.AuthModels.AuthResult;
import com.processmap.auth.dto.AuthModels.LoginRequest;
import com.processmap.auth.dto.AuthModels.SignupRequest;
import com.processmap.auth.dto.AuthModels.UpdateUserRequest;
import com.processmap.auth.dto.AuthModels.UserResponse;
import com.processmap.auth.mapper.AuthMapper;
import com.processmap.auth.service.AuthService;
import com.processmap.auth.service.RefreshFamilyRevocationService;
import com.processmap.exception.ApiException;
import com.processmap.security.AuthenticatedUser;
import com.processmap.security.JwtService;
import com.processmap.security.JwtService.IssuedAccessToken;
import com.processmap.project.service.ProjectService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.UUID;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implements email authentication and rotating refresh-token sessions. */
@Service
public class AuthServiceImpl implements AuthService {
    private static final Pattern ASCII_EMAIL = Pattern.compile("^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$");
    private static final char[] USR_UID_ALPHABET =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".toCharArray();
    private static final SecureRandom USR_UID_RANDOM = new SecureRandom();
    private final AuthMapper mapper;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;
    private final RefreshFamilyRevocationService refreshFamilyRevocationService;
    private final ProjectService projectService;
    private final long accessSeconds;
    private final long refreshSeconds;

    /** Creates the authentication use-case service. */
    public AuthServiceImpl(AuthMapper mapper, JwtService jwtService, PasswordEncoder passwordEncoder,
                           RefreshFamilyRevocationService refreshFamilyRevocationService,
                           ProjectService projectService,
                           @Value("${processmap.jwt.access-token-seconds}") long accessSeconds,
                           @Value("${processmap.jwt.refresh-token-seconds}") long refreshSeconds) {
        // 1. Retain collaborators and token policy through constructor injection.
        this.mapper = mapper;
        this.jwtService = jwtService;
        this.passwordEncoder = passwordEncoder;
        this.refreshFamilyRevocationService = refreshFamilyRevocationService;
        this.projectService = projectService;
        this.accessSeconds = accessSeconds;
        this.refreshSeconds = refreshSeconds;
        // 2. Enforce authentication-session expiry invariants when database CHECK is unavailable.
        if (accessSeconds <= 0 || refreshSeconds <= 0 || accessSeconds > refreshSeconds) {
            throw new IllegalArgumentException("JWT lifetimes must be positive and access must not exceed refresh");
        }
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public AuthResult signup(SignupRequest request, String userAgent) {
        // 1. Normalize the email before identity comparison.
        String email = normalizeEmail(request.email());
        // 2. Allow an existing enterprise USR account to activate ProcessMap exactly once.
        UsrAccountRecord existing = mapper.selectUsrAccountByEmail(email);
        if (existing != null && existing.passwordHash() != null) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS", "이미 가입된 이메일입니다.");
        }
        String userName = request.name().trim();
        String passwordHash = passwordEncoder.encode(request.password());
        String usrUid;
        if (existing == null) {
            // 3. Create a new enterprise user with the agreed random identifier.
            usrUid = generateUsrUid();
            if (mapper.insertUsrAccount(usrUid, email, userName, passwordHash) != 1) {
                throw new IllegalStateException("USR account creation did not persist exactly one row");
            }
        } else {
            // 4. Preserve the enterprise identity while adding only the ProcessMap credential.
            usrUid = existing.usrUid();
            if (mapper.activateUsrAccount(usrUid, userName, passwordHash) != 1) {
                throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS", "이미 가입된 이메일입니다.");
            }
        }
        // 5. Reuse an unlinked legacy internal user when possible; otherwise create the bridge row.
        mapper.linkInternalUserByEmail(usrUid, email, userName, passwordHash);
        UserRecord linked = mapper.selectUserByEmail(email);
        if (linked == null && mapper.insertInternalUser(usrUid, email, userName, passwordHash) <= 0) {
            throw new IllegalStateException("ProcessMap user link did not persist");
        }
        // 6. Reload the activated account identity for project onboarding and session issuance.
        UserRecord created = mapper.selectUserByEmail(email);
        // 7. Restore a valid enterprise default project or create a private starter workspace.
        projectService.ensureDefaultWorkspace(created.userId(), created.usrUid(), created.userName(),
                created.defaultProjectId());
        // 8. Issue the first authenticated session after onboarding succeeds atomically.
        return createSession(created, request.clientInstanceId(), userAgent);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public AuthResult login(LoginRequest request, String userAgent) {
        // 1. Normalize the enterprise login identifier before credential lookup.
        String email = normalizeEmail(request.email());
        // 2. Select one deterministic USR credential when legacy duplicate login IDs exist.
        UsrAccountRecord account = mapper.selectUsrAccountByEmail(email);
        // 3. Return one generic failure for missing and invalid enterprise credentials.
        if (account == null || !passwordEncoder.matches(request.password(), account.passwordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "이메일 또는 비밀번호가 올바르지 않습니다.");
        }
        // 4. Link the verified enterprise identity to the internal ProcessMap identity on first login.
        UserRecord user = ensureInternalUser(account, email);
        // 5. Reconcile default membership and starter-map state before login completes.
        projectService.ensureDefaultWorkspace(user.userId(), user.usrUid(), user.userName(),
                user.defaultProjectId());
        // 6. Issue a new independent authenticated session.
        return createSession(user, request.clientInstanceId(), userAgent);
    }

    /** Returns an active internal identity, creating its bridge only after USR password verification. */
    private UserRecord ensureInternalUser(UsrAccountRecord account, String email) {
        // 1. Reuse an already active internal identity without changing its enterprise bridge.
        if (account.userId() != null && "ACTIVE".equals(account.userStatusCode())) {
            // Query the complete active identity required for project and session creation.
            UserRecord existing = mapper.selectUserByEmail(email);
            if (existing != null) {
                return existing;
            }
        }
        // 2. Attach any unlinked legacy identity that already owns the normalized email.
        mapper.linkInternalUserByEmail(account.usrUid(), email, account.userName(), account.passwordHash());
        // Query whether the legacy bridge resolved the verified enterprise identity.
        UserRecord linked = mapper.selectUserByEmail(email);
        if (linked != null) {
            return linked;
        }
        // 3. Upsert an active internal bridge so concurrent first logins remain idempotent.
        if (mapper.insertInternalUser(account.usrUid(), email, account.userName(), account.passwordHash()) <= 0) {
            throw new IllegalStateException("ProcessMap user link did not persist");
        }
        // 4. Reload and require the complete active identity before creating projects or sessions.
        UserRecord created = mapper.selectUserByEmail(email);
        if (created == null) {
            throw new IllegalStateException("ProcessMap user link could not be reloaded");
        }
        return created;
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public AuthResult refresh(String refreshToken) {
        // 1. Resolve the opaque token only through its hash.
        RefreshGrant grant = mapper.selectRefreshGrantByHash(hash(refreshToken));
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        // 2. Reject expired, revoked, or previously consumed refresh tokens.
        if (grant == null || grant.revokedAt() != null || grant.usedAt() != null || !grant.expiresAt().isAfter(now)
                || !grant.sessionRefreshExpiresAt().isAfter(now) || grant.rotationNo() < 0
                || grant.rotationNo() == Integer.MAX_VALUE) {
            if (grant != null) {
                // 3. Persist compromise revocation outside the transaction that will throw.
                refreshFamilyRevocationService.revokeForReuse(grant.authSessionId(), now);
            }
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "로그인 세션이 만료되었습니다.");
        }
        // 3. Atomically consume the current refresh token.
        if (mapper.markRefreshTokenUsed(grant.refreshTokenId(), now) != 1) {
            // 4. Persist family revocation when concurrent rotation wins the consume race.
            refreshFamilyRevocationService.revokeForReuse(grant.authSessionId(), now);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "REFRESH_TOKEN_REUSED", "로그인 세션이 만료되었습니다.");
        }
        // 4. Rotate the refresh token within the existing session family.
        String next = UUID.randomUUID() + "." + UUID.randomUUID();
        LocalDateTime successorExpiresAt = refreshSuccessorExpiry(now, refreshSeconds, grant.sessionRefreshExpiresAt());
        // 6. Insert the successor without extending the authentication session's fixed lifetime.
        mapper.insertRefreshToken(grant.authSessionId(), grant.refreshTokenId(), hash(next), UUID.randomUUID().toString(),
                grant.rotationNo() + 1, successorExpiresAt);
        // 5. Return a new access token and the rotated opaque cookie value.
        AuthenticatedUser principal = new AuthenticatedUser(grant.userId(), grant.authSessionId(), grant.email(), grant.userName());
        IssuedAccessToken accessToken = jwtService.issueAccessTokenWithMetadata(principal);
        // 7. Update the session with newly issued access-token audit metadata.
        mapper.updateAuthSessionAccess(grant.authSessionId(), accessToken.jti(),
                LocalDateTime.ofInstant(accessToken.expiresAt(), ZoneOffset.UTC), now);
        return new AuthResult(new AuthResponse(grant.userId(), grant.email(), grant.userName(),
                accessToken.token()), next, refreshSeconds);
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public void logout(String refreshToken) {
        // 1. Resolve the current session without exposing token values.
        RefreshGrant grant = mapper.selectRefreshGrantByHash(hash(refreshToken));
        if (grant == null) return;
        // 2. Revoke the complete refresh family idempotently.
        mapper.revokeSession(grant.authSessionId(), "LOGOUT", LocalDateTime.now(ZoneOffset.UTC));
    }

    /** {@inheritDoc} */
    @Override
    @Transactional(readOnly = true)
    public UserResponse me(AuthenticatedUser user) {
        // 1. Query the current account so renamed profiles are not stale JWT claims.
        UserRecord record = mapper.selectUserById(user.userId());
        if (record == null) throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        // 2. Return only public account fields.
        return new UserResponse(record.userId(), record.email(), record.userName());
    }

    /** {@inheritDoc} */
    @Override
    @Transactional
    public UserResponse update(AuthenticatedUser user, UpdateUserRequest request) {
        // 1. Hash an optional replacement password before persistence.
        String passwordHash = request.password() == null || request.password().isBlank()
                ? null : passwordEncoder.encode(request.password());
        // 2. Update the authenticated account and verify the affected row.
        if (mapper.updateUsrAccount(user.userId(), request.name().trim(), passwordHash) != 1) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }
        // 3. Keep the internal display profile synchronized without using it for authentication.
        mapper.updateInternalUserProfile(user.userId(), request.name().trim(), passwordHash);
        // 4. Return the refreshed public account.
        return me(user);
    }

    /** Creates a persisted session and refresh token for a verified account. */
    private AuthResult createSession(UserRecord user, String clientInstanceId, String userAgent) {
        // 1. Generate independent opaque session and refresh identifiers.
        String familyId = UUID.randomUUID().toString();
        String refreshToken = UUID.randomUUID() + "." + UUID.randomUUID();
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        // 2. Insert the authentication session without storing access token material.
        mapper.insertAuthSession(user.userId(), familyId, UUID.randomUUID().toString(), now.plusSeconds(accessSeconds),
                now.plusSeconds(refreshSeconds), clientInstanceId, userAgent);
        // 3. Reload the generated session identifier by its unique family key.
        Long sessionId = mapper.selectAuthSessionIdByFamily(familyId);
        // 4. Insert the hashed root refresh token.
        mapper.insertRefreshToken(sessionId, null, hash(refreshToken), UUID.randomUUID().toString(), 0,
                now.plusSeconds(refreshSeconds));
        // 5. Return the public identity and cookie value separately.
        AuthenticatedUser principal = new AuthenticatedUser(user.userId(), sessionId, user.email(), user.userName());
        IssuedAccessToken accessToken = jwtService.issueAccessTokenWithMetadata(principal);
        // 6. Replace placeholder session audit metadata with the issued access-token values.
        mapper.updateAuthSessionAccess(sessionId, accessToken.jti(),
                LocalDateTime.ofInstant(accessToken.expiresAt(), ZoneOffset.UTC), now);
        return new AuthResult(new AuthResponse(user.userId(), user.email(), user.userName(),
                accessToken.token()), refreshToken, refreshSeconds);
    }

    /** Caps a rotated refresh token at the authentication session's fixed final expiry. */
    static LocalDateTime refreshSuccessorExpiry(LocalDateTime now, long refreshSeconds,
                                                LocalDateTime sessionRefreshExpiresAt) {
        // 1. Choose the earlier sliding-token candidate or fixed session expiry.
        LocalDateTime candidate = now.plusSeconds(refreshSeconds);
        return candidate.isBefore(sessionRefreshExpiresAt) ? candidate : sessionRefreshExpiresAt;
    }

    /** Normalizes and validates an ASCII-only email account identifier. */
    static String normalizeEmail(String value) {
        // 1. Normalize case with a locale-independent rule before identity comparison.
        String email = value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
        // 2. Reject Unicode, malformed domains, and values beyond the persisted email bound.
        if (email.length() > 30 || !ASCII_EMAIL.matcher(email).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", "A valid ASCII email address is required.");
        }
        return email;
    }

    /** Generates the agreed random alphanumeric 36-character enterprise user identifier. */
    private String generateUsrUid() {
        // 1. Use cryptographically strong randomness without punctuation or predictable prefixes.
        StringBuilder uid = new StringBuilder(36);
        for (int index = 0; index < 36; index++) {
            uid.append(USR_UID_ALPHABET[USR_UID_RANDOM.nextInt(USR_UID_ALPHABET.length)]);
        }
        return uid.toString();
    }

    /** Returns a stable non-reversible SHA-256 token digest. */
    private String hash(String value) {
        // 1. Hash the high-entropy token for safe equality lookup.
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            // 2. Convert an impossible JDK configuration failure into an application failure.
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
