package com.processmap.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

/** Verifies compatibility with the enterprise USR.PWD SHA-256 policy. */
class Sha256PasswordEncoderTest {
    private final Sha256PasswordEncoder encoder = new Sha256PasswordEncoder();

    /** Encodes UTF-8 password text as lowercase unsalted SHA-256 hexadecimal. */
    @Test
    void encodesUsrPasswordPolicy() {
        // 1. Hash a known password vector.
        String encoded = encoder.encode("abc");
        // 2. Verify the standard SHA-256 hexadecimal representation.
        assertThat(encoded).isEqualTo(
                "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    /** Matches valid digests without depending on hexadecimal letter case. */
    @Test
    void matchesValidUsrPasswordDigest() {
        // 1. Encode a password and normalize the stored representation to uppercase.
        String stored = encoder.encode("ProcessMap1!").toUpperCase();
        // 2. Verify the correct password succeeds and an incorrect password fails.
        assertThat(encoder.matches("ProcessMap1!", stored)).isTrue();
        assertThat(encoder.matches("ProcessMap2!", stored)).isFalse();
    }

    /** Rejects missing raw passwords and malformed stored digests safely. */
    @Test
    void rejectsMissingOrMalformedPasswordValues() {
        // 1. Verify encoding does not accept an absent password.
        assertThatThrownBy(() -> encoder.encode(null)).isInstanceOf(IllegalArgumentException.class);
        // 2. Verify matching returns false for absent or non-SHA-256 database values.
        assertThat(encoder.matches(null, encoder.encode("password"))).isFalse();
        assertThat(encoder.matches("password", null)).isFalse();
        assertThat(encoder.matches("password", "not-a-sha256-digest")).isFalse();
    }
}
