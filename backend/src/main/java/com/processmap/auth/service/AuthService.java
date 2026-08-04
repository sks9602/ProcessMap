package com.processmap.auth.service;

import com.processmap.auth.dto.AuthModels.AuthResult;
import com.processmap.auth.dto.AuthModels.LoginRequest;
import com.processmap.auth.dto.AuthModels.SignupRequest;
import com.processmap.auth.dto.AuthModels.UpdateUserRequest;
import com.processmap.auth.dto.AuthModels.UserResponse;
import com.processmap.security.AuthenticatedUser;

/** Declares account authentication and session lifecycle use cases. */
public interface AuthService {
    /** @return a new authenticated session */
    AuthResult signup(SignupRequest request, String userAgent);

    /** @return a new authenticated session */
    AuthResult login(LoginRequest request, String userAgent);

    /** @return rotated authenticated session */
    AuthResult refresh(String refreshToken);

    /** Revokes the session identified by its refresh token. */
    void logout(String refreshToken);

    /** @return current account */
    UserResponse me(AuthenticatedUser user);

    /** @return updated account */
    UserResponse update(AuthenticatedUser user, UpdateUserRequest request);
}
