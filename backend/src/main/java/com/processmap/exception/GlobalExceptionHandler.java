package com.processmap.exception;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Converts application and validation failures into the shared safe error response. */
@RestControllerAdvice
public class GlobalExceptionHandler {
    private static final Logger LOGGER = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    /** Creates the stateless exception handler. */
    public GlobalExceptionHandler() {
        // 1. No mutable exception state is required.
    }

    /**
     * Converts an expected API failure.
     * @param exception application failure
     * @return status-aligned response
     */
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiError> handleApi(ApiException exception) {
        // 1. Build a safe response without internal exception details.
        return ResponseEntity.status(exception.status()).body(new ApiError(
                exception.code(), exception.getMessage(), List.of(), OffsetDateTime.now()));
    }

    /**
     * Converts Bean Validation failures.
     * @param exception validation failure
     * @return bad-request response
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException exception) {
        // 1. Extract only public field validation messages.
        List<String> details = exception.getBindingResult().getFieldErrors().stream()
                .map(error -> error.getField() + ": " + error.getDefaultMessage()).toList();
        // 2. Return the stable validation error envelope.
        return ResponseEntity.badRequest().body(new ApiError(
                "VALIDATION_FAILED", "요청 값이 올바르지 않습니다.", details, OffsetDateTime.now()));
    }

    /** Converts malformed JSON, missing headers, and invalid path or query types. */
    @ExceptionHandler({HttpMessageNotReadableException.class, MissingRequestHeaderException.class,
            MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ApiError> handleMalformedRequest(Exception exception) {
        // 1. Return a stable bad-request envelope without parser implementation details.
        return ResponseEntity.badRequest().body(new ApiError(
                "MALFORMED_REQUEST", "요청 형식이 올바르지 않습니다.", List.of(), OffsetDateTime.now()));
    }

    /** Converts database uniqueness and integrity races to a safe conflict response. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiError> handleDataConflict(DataIntegrityViolationException exception) {
        // 1. Hide constraint names and bound values while preserving conflict semantics.
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ApiError(
                "DATA_CONFLICT", "동일한 데이터가 이미 존재하거나 변경이 충돌했습니다.", List.of(), OffsetDateTime.now()));
    }

    /**
     * Converts unexpected failures without exposing internal details.
     * @param exception unexpected failure
     * @return internal-error response
     */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handleUnexpected(Exception exception) {
        // 1. Log the failure type and stack trace without request bodies or credentials.
        LOGGER.error("Unhandled backend failure type={}", exception.getClass().getName(), exception);
        // 2. Avoid reflecting exception messages or stack traces to the caller.
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(new ApiError(
                "INTERNAL_ERROR", "서버 오류가 발생했습니다.", List.of(), OffsetDateTime.now()));
    }
}
