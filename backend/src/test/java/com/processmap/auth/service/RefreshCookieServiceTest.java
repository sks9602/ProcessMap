package com.processmap.auth.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.processmap.auth.dto.AuthModels.AuthResult;
import com.processmap.auth.dto.AuthModels.AuthResponse;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockHttpServletResponse;

/** Verifies refresh cookies remain scoped beneath the deployed application context path. */
class RefreshCookieServiceTest {

    /** Writes the context path into successful authentication cookies. */
    @Test
    void writesRefreshCookieBelowProcessMapContextPath() {
        // 1. Write a refresh cookie using the production context path.
        RefreshCookieService service = new RefreshCookieService(false, "/prcm");
        MockHttpServletResponse response = new MockHttpServletResponse();
        service.write(response, new AuthResult(new AuthResponse(1, "member@example.com", "Member", "access-token"),
                "refresh-token", 3600));

        // 2. Keep the credential available to refresh/logout endpoints only.
        assertThat(response.getHeader(HttpHeaders.SET_COOKIE))
                .contains("PRCM_REFRESH=refresh-token")
                .contains("Path=/prcm/api/auth")
                .contains("HttpOnly")
                .contains("SameSite=Lax");
    }
}
