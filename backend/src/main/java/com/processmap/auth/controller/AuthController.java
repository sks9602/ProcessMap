package com.processmap.auth.controller;

import com.processmap.auth.dto.AuthModels.AuthResponse;
import com.processmap.auth.dto.AuthModels.AuthResult;
import com.processmap.auth.dto.AuthModels.LoginRequest;
import com.processmap.auth.dto.AuthModels.SignupRequest;
import com.processmap.auth.dto.AuthModels.UpdateUserRequest;
import com.processmap.auth.dto.AuthModels.UserResponse;
import com.processmap.auth.service.AuthService;
import com.processmap.auth.service.RefreshCookieService;
import com.processmap.exception.ApiException;
import com.processmap.security.AuthenticatedUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes email account and secure refresh-cookie endpoints. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final String REFRESH_COOKIE = "PRCM_REFRESH";
    private final AuthService service;
    private final RefreshCookieService refreshCookieService;

    /** Creates the authentication controller. */
    public AuthController(AuthService service, RefreshCookieService refreshCookieService) {
        // 1. Retain only the use-case interface.
        this.service = service;
        this.refreshCookieService = refreshCookieService;
    }

    /** Registers an account and starts its first session. */
    @PostMapping("/signup")
    public ResponseEntity<AuthResponse> signup(@Valid @RequestBody SignupRequest request,
                                               HttpServletRequest servletRequest,
                                               HttpServletResponse servletResponse) {
        // 1. Register the account through the authentication service.
        AuthResult result = service.signup(request, servletRequest.getHeader("User-Agent"));
        // 2. Attach the refresh value as an inaccessible secure cookie.
        writeRefreshCookie(servletResponse, result);
        // 3. Return the access token and public identity.
        return ResponseEntity.status(201).body(result.response());
    }

    /** Verifies credentials and starts a new session. */
    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest servletRequest,
                              HttpServletResponse servletResponse) {
        // 1. Authenticate credentials through the service.
        AuthResult result = service.login(request, servletRequest.getHeader("User-Agent"));
        // 2. Issue the refresh cookie independently from the JSON body.
        writeRefreshCookie(servletResponse, result);
        // 3. Return the public session response.
        return result.response();
    }

    /** Rotates a valid refresh cookie and returns a new access token. */
    @PostMapping("/refresh")
    public AuthResponse refresh(@CookieValue(value = REFRESH_COOKIE, required = false) String refreshToken,
                                HttpServletResponse servletResponse) {
        // 1. Convert an absent or cleared cookie into a stable authentication failure.
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN",
                    "A valid refresh token is required.");
        }
        // 2. Rotate the opaque refresh token through the service.
        AuthResult result = service.refresh(refreshToken);
        // 3. Replace the old cookie with the rotated value.
        writeRefreshCookie(servletResponse, result);
        // 4. Return the renewed access token.
        return result.response();
    }

    /** Revokes the current refresh session and expires its cookie. */
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@CookieValue(value = REFRESH_COOKIE, required = false) String refreshToken,
                                       HttpServletResponse servletResponse) {
        // 1. Revoke a supplied session idempotently.
        if (refreshToken != null) service.logout(refreshToken);
        // 2. Expire the browser cookie even when the database session is absent.
        refreshCookieService.clear(servletResponse);
        // 3. Return an empty successful response.
        return ResponseEntity.noContent().build();
    }

    /** Returns the current account. */
    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal AuthenticatedUser user) {
        // 1. Delegate current-profile retrieval to the service.
        return service.me(user);
    }

    /** Updates the current account's name and optional password. */
    @PutMapping("/user")
    public UserResponse update(@AuthenticationPrincipal AuthenticatedUser user,
                               @Valid @RequestBody UpdateUserRequest request) {
        // 1. Delegate authenticated account mutation to the service.
        return service.update(user, request);
    }

    /** Writes an opaque refresh token as an HttpOnly cookie. */
    private void writeRefreshCookie(HttpServletResponse response, AuthResult result) {
        // 1. Build and append a secure refresh cookie with the configured lifetime.
        refreshCookieService.write(response, result);
    }
}
