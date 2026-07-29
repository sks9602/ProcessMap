package com.processmap.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Groups the authentication API's immutable request and response contracts. */
public final class AuthModels {
    private static final String ASCII_EMAIL = "^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$";
    /** Prevents construction of the contract namespace. */
    private AuthModels() {
        // 1. Keep this type as a namespace only.
    }

    /** Carries email credentials for login. */
    public record LoginRequest(@Email @NotBlank @Size(max = 30) @Pattern(regexp = ASCII_EMAIL) String email,
                               @NotBlank String password,
                               @NotBlank String clientInstanceId) {
    }

    /** Carries validated registration fields. */
    public record SignupRequest(@Email @NotBlank @Size(max = 30) @Pattern(regexp = ASCII_EMAIL) String email,
                                @NotBlank @Size(max = 100) String name,
                                @NotBlank @Size(min = 8, max = 100)
                                @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d)(?=.*[^A-Za-z0-9\\s]).+$") String password,
                                @NotBlank String clientInstanceId) {
    }

    /** Carries editable account profile fields. */
    public record UpdateUserRequest(@NotBlank @Size(max = 100) String name,
                                    @Size(min = 8, max = 100)
                                    @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d)(?=.*[^A-Za-z0-9\\s]).+$") String password) {
    }

    /** Returns the authenticated user and access token expected by the frontend. */
    public record AuthResponse(long id, String email, String name, String token) {
    }

    /** Returns the authenticated account without secrets. */
    public record UserResponse(long id, String email, String name) {
    }

    /** Pairs the public response with the refresh cookie's opaque value. */
    public record AuthResult(AuthResponse response, String refreshToken, long refreshMaxAgeSeconds) {
    }
}
