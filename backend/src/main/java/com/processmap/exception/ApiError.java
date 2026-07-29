package com.processmap.exception;

import java.time.OffsetDateTime;
import java.util.List;

/** Defines the stable JSON error contract returned to API clients. */
public record ApiError(String code, String message, List<String> details, OffsetDateTime timestamp) {
}
