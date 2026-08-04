package com.processmap.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Verifies development SQL logging never prints sensitive-table parameter values. */
class MaskingP6SpyFormatterTest {
    /** Creates the stateless formatter test fixture. */
    MaskingP6SpyFormatterTest() {
        // 1. No shared mutable fixture is required.
    }

    /** Redacts an authentication statement containing credential material. */
    @Test
    void redactsSensitiveAuthenticationSql() {
        // 1. Format a representative statement with an intentionally recognizable secret.
        String message = new MaskingP6SpyFormatter().formatMessage(1, "", 4, "statement", "",
                "INSERT INTO PRCM_REFRESH_TOKEN (TOKEN_HASH) VALUES ('never-log-this')", "");
        // 2. Confirm table SQL and bound secret are both absent.
        assertThat(message).contains("[SENSITIVE SQL REDACTED]").doesNotContain("never-log-this");
    }
}
