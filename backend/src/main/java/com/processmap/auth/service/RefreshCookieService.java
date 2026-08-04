package com.processmap.auth.service;

import com.processmap.auth.dto.AuthModels.AuthResult;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/** Writes and expires the HttpOnly refresh cookie used by email-authenticated sessions. */
@Component
public class RefreshCookieService {
    private static final String REFRESH_COOKIE = "PRCM_REFRESH";
    private final boolean secure;
    private final String cookiePath;

    /** Creates the cookie writer from deployment-specific transport policy. */
    public RefreshCookieService(@Value("${processmap.auth.refresh-cookie-secure}") boolean secure,
                                @Value("${server.servlet.context-path:/}") String contextPath) {
        // 1. Retain whether the current deployment requires HTTPS-only cookies.
        this.secure = secure;
        // 2. Scope refresh credentials to the authentication API below the deployed context path.
        String normalizedContextPath = contextPath == null || contextPath.isBlank() || "/".equals(contextPath)
                ? "" : "/" + contextPath.replaceAll("^/+|/+$", "");
        this.cookiePath = normalizedContextPath + "/api/auth";
    }

    /** Writes the opaque refresh value returned by a successful authentication flow. */
    public void write(HttpServletResponse response, AuthResult result) {
        // 1. Append the protected refresh cookie without exposing it in redirect URLs.
        response.addHeader(HttpHeaders.SET_COOKIE,
                build(result.refreshToken(), result.refreshMaxAgeSeconds()).toString());
    }

    /** Expires the refresh cookie in the browser. */
    public void clear(HttpServletResponse response) {
        // 1. Replace the cookie with an immediately expired value.
        response.addHeader(HttpHeaders.SET_COOKIE, build("", 0).toString());
    }

    /** Builds the common first-party refresh-cookie policy. */
    private ResponseCookie build(String value, long maxAgeSeconds) {
        // 1. Restrict script access and cross-site transmission of refresh credentials.
        return ResponseCookie.from(REFRESH_COOKIE, value).httpOnly(true).secure(secure).sameSite("Lax")
                .path(cookiePath).maxAge(Duration.ofSeconds(maxAgeSeconds)).build();
    }
}
