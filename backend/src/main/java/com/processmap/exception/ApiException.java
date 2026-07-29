package com.processmap.exception;

import org.springframework.http.HttpStatus;

/** Carries a stable API error code and HTTP status through service boundaries. */
public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;

    /**
     * Creates an API exception.
     * @param status HTTP status
     * @param code stable machine-readable code
     * @param message safe user-facing message
     */
    public ApiException(HttpStatus status, String code, String message) {
        // 1. Preserve the safe message in the base exception.
        super(message);
        // 2. Retain transport metadata for centralized conversion.
        this.status = status;
        this.code = code;
    }

    /** @return HTTP status */
    public HttpStatus status() {
        // 1. Return immutable status metadata.
        return status;
    }

    /** @return stable error code */
    public String code() {
        // 1. Return immutable code metadata.
        return code;
    }
}
