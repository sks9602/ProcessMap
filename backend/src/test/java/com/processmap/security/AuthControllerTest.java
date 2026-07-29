package com.processmap.auth.controller;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.processmap.auth.service.AuthService;
import com.processmap.auth.service.RefreshCookieService;
import com.processmap.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/** Verifies refresh-cookie authentication failures at the HTTP controller boundary. */
class AuthControllerTest {
    private final AuthService service = mock(AuthService.class);
    private MockMvc mockMvc;

    /** Creates standalone MVC routing with the production exception advice. */
    @BeforeEach
    void setUp() {
        // 1. Build the controller route without invoking security or persistence infrastructure.
        mockMvc = MockMvcBuilders.standaloneSetup(new AuthController(service, mock(RefreshCookieService.class)))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    /** Returns a safe 401 response when logout has removed the refresh cookie. */
    @Test
    void refreshWithoutCookieReturnsUnauthorized() throws Exception {
        // 1. Invoke refresh without the PRCM_REFRESH cookie.
        mockMvc.perform(post("/api/auth/refresh"))
                // 2. Verify the stable authentication error instead of an internal failure.
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_REFRESH_TOKEN"));
        // 3. Ensure the missing credential never reaches the session service.
        verifyNoInteractions(service);
    }

    /** Returns the same safe 401 response for a cleared blank refresh cookie. */
    @Test
    void refreshWithBlankCookieReturnsUnauthorized() throws Exception {
        // 1. Invoke refresh with the cleared cookie value produced during logout.
        mockMvc.perform(post("/api/auth/refresh").cookie(new jakarta.servlet.http.Cookie("PRCM_REFRESH", "")))
                // 2. Verify blank credentials use the same stable response contract.
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_REFRESH_TOKEN"));
        // 3. Ensure the blank credential never reaches the session service.
        verifyNoInteractions(service);
    }
}
