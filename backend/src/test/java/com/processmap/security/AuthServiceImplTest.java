package com.processmap.auth.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.processmap.auth.domain.AuthRecords.UserRecord;
import com.processmap.auth.domain.AuthRecords.UsrAccountRecord;
import com.processmap.auth.mapper.AuthMapper;
import com.processmap.auth.dto.AuthModels.LoginRequest;
import com.processmap.auth.dto.AuthModels.SignupRequest;
import com.processmap.auth.service.RefreshFamilyRevocationService;
import com.processmap.exception.ApiException;
import com.processmap.project.service.ProjectService;
import com.processmap.security.JwtService;
import com.processmap.security.JwtService.IssuedAccessToken;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.LocalDateTime;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Verifies fixed authentication-session lifetime calculations. */
class AuthServiceImplTest {
    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    /** Caps successor refresh expiry at the session's immutable final expiry. */
    @Test
    void capsSuccessorAtSessionFinalExpiry() {
        // 1. Calculate a successor whose nominal lifetime exceeds the session boundary.
        LocalDateTime now = LocalDateTime.of(2026, 7, 16, 0, 0);
        LocalDateTime finalExpiry = now.plusMinutes(5);
        // 2. Verify rotation cannot extend the authentication session lifetime.
        assertThat(AuthServiceImpl.refreshSuccessorExpiry(now, 3600, finalExpiry)).isEqualTo(finalExpiry);
    }

    /** Accepts a normalized ASCII email identifier. */
    @Test
    void acceptsAndNormalizesAsciiEmail() {
        // 1. Normalize a mixed-case ASCII email identifier.
        assertThat(AuthServiceImpl.normalizeEmail(" User.Test+tag@Example.COM "))
                .isEqualTo("user.test+tag@example.com");
        // 2. Verify both public authentication DTOs accept the same identifier.
        assertThat(validator.validate(new LoginRequest("user.test@example.com", "password", "client"))).isEmpty();
        assertThat(validator.validate(new SignupRequest("user.test@example.com", "User", "Abcd1234!", "client"))).isEmpty();
    }

    /** Rejects Unicode characters in email identifiers at DTO and service boundaries. */
    @Test
    void rejectsUnicodeEmailIdentifier() {
        // 1. Verify controller-bound login and signup requests reject Unicode identifiers.
        assertThat(validator.validate(new LoginRequest("사용자@example.com", "password", "client"))).isNotEmpty();
        assertThat(validator.validate(new SignupRequest("사용자@example.com", "User", "Abcd1234!", "client"))).isNotEmpty();
        // 2. Verify direct service invocation cannot bypass the ASCII-only invariant.
        assertThatThrownBy(() -> AuthServiceImpl.normalizeEmail("사용자@example.com"))
                .isInstanceOfSatisfying(ApiException.class,
                        exception -> assertThat(exception.code()).isEqualTo("INVALID_EMAIL"));
    }

    /** Creates a personal starter workspace before completing a new account's first session. */
    @Test
    void signupCreatesPersonalWorkspace() {
        // 1. Arrange a unique account and the minimum session issuance collaborators.
        AuthMapper mapper = mock(AuthMapper.class);
        JwtService jwtService = mock(JwtService.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        ProjectService projectService = mock(ProjectService.class);
        UserRecord created = new UserRecord(7, "A1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q7R8",
                "new.user@example.com", "New User", "hash", "ACTIVE", null);
        when(mapper.selectUserByEmail("new.user@example.com")).thenReturn(null, created);
        when(encoder.encode("Abcd1234!")).thenReturn("hash");
        when(mapper.insertUsrAccount(anyString(), anyString(), anyString(), anyString())).thenReturn(1);
        when(mapper.insertInternalUser(anyString(), anyString(), anyString(), anyString())).thenReturn(1);
        when(mapper.selectAuthSessionIdByFamily(anyString())).thenReturn(70L);
        when(jwtService.issueAccessTokenWithMetadata(any())).thenReturn(
                new IssuedAccessToken("access", "jti", Instant.now().plusSeconds(300)));
        AuthServiceImpl service = new AuthServiceImpl(mapper, jwtService, encoder,
                mock(RefreshFamilyRevocationService.class), projectService, 300, 3600);
        // 2. Register the account.
        service.signup(new SignupRequest("new.user@example.com", "New User", "Abcd1234!", "client"), "test");
        // 3. Verify onboarding receives the generated account identity.
        verify(projectService).ensureDefaultWorkspace(7,
                "A1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q7R8", "New User", null);
    }

    /** Creates the internal ProcessMap bridge only after a first-time USR login is verified. */
    @Test
    void loginCreatesInternalBridgeForVerifiedUsrAccount() {
        // 1. Arrange a verified enterprise account without an internal ProcessMap identity.
        AuthMapper mapper = mock(AuthMapper.class);
        JwtService jwtService = mock(JwtService.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        ProjectService projectService = mock(ProjectService.class);
        UsrAccountRecord account = new UsrAccountRecord(
                "USR000000000000000000000000000000001",
                "first.login@example.com", "First Login", "sha256", null, null, null);
        UserRecord created = new UserRecord(
                11, account.usrUid(), account.email(), account.userName(), account.passwordHash(), "ACTIVE", null);
        when(mapper.selectUsrAccountByEmail(account.email())).thenReturn(account);
        when(encoder.matches("Valid123!", account.passwordHash())).thenReturn(true);
        when(mapper.selectUserByEmail(account.email())).thenReturn(null, created);
        when(mapper.insertInternalUser(account.usrUid(), account.email(), account.userName(),
                account.passwordHash())).thenReturn(1);
        when(mapper.selectAuthSessionIdByFamily(anyString())).thenReturn(110L);
        when(jwtService.issueAccessTokenWithMetadata(any())).thenReturn(
                new IssuedAccessToken("access", "jti", Instant.now().plusSeconds(300)));
        AuthServiceImpl service = new AuthServiceImpl(mapper, jwtService, encoder,
                mock(RefreshFamilyRevocationService.class), projectService, 300, 3600);
        // 2. Authenticate the enterprise account for the first time.
        service.login(new LoginRequest(account.email(), "Valid123!", "client"), "test");
        // 3. Verify the internal bridge and starter workspace were created for the selected USR identity.
        verify(mapper).insertInternalUser(account.usrUid(), account.email(), account.userName(),
                account.passwordHash());
        verify(projectService).ensureDefaultWorkspace(
                created.userId(), created.usrUid(), created.userName(), created.defaultProjectId());
    }

}
