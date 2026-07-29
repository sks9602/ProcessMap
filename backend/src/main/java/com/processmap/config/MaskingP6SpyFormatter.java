package com.processmap.config;

import com.p6spy.engine.spy.appender.MessageFormattingStrategy;

/** Prevents p6spy development logs from exposing authentication and invitation values. */
public class MaskingP6SpyFormatter implements MessageFormattingStrategy {
    /** Creates the stateless formatter. */
    public MaskingP6SpyFormatter() {
        // 1. No formatter state is required.
    }

    /** {@inheritDoc} */
    @Override
    public String formatMessage(int connectionId, String now, long elapsed, String category,
                                String prepared, String sql, String url) {
        // 1. Replace all sensitive-table statements rather than attempting fragile value-level masking.
        String upper = sql == null ? "" : sql.toUpperCase();
        boolean sensitive = upper.contains("PRCM_USER") || upper.contains("PRCM_AUTH_SESSION")
                || upper.contains("PRCM_REFRESH_TOKEN") || upper.contains("PRCM_PROJECT_SHARE_CODE")
                || upper.contains("PROJECT_SHARE_ID") || upper.contains("PRCM_PASSWORD_HASH");
        String safeSql = sensitive ? "[SENSITIVE SQL REDACTED]" : sql;
        // 2. Retain timing and category metadata useful for local diagnostics.
        return "p6spy | " + elapsed + "ms | " + category + " | " + safeSql;
    }
}
