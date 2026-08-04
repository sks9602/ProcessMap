package com.processmap.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Implements the legacy USR.PWD unsalted SHA-256 hexadecimal password policy.
 *
 * <p>This encoder exists for compatibility with the enterprise USR table. New
 * applications should normally prefer an adaptive password hash.</p>
 */
public final class Sha256PasswordEncoder implements PasswordEncoder {
    private static final Pattern SHA256_HEX = Pattern.compile("^[0-9A-Fa-f]{64}$");

    /** Creates a stateless SHA-256 encoder. */
    public Sha256PasswordEncoder() {
        // 1. No encoder state is required.
    }

    /** {@inheritDoc} */
    @Override
    public String encode(CharSequence rawPassword) {
        // 1. Reject a missing password instead of hashing an ambiguous null value.
        if (rawPassword == null) {
            throw new IllegalArgumentException("rawPassword cannot be null");
        }
        // 2. Hash the UTF-8 password and return the USR.PWD lowercase hexadecimal format.
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(rawPassword.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            // 3. Convert an impossible JDK configuration failure into an application failure.
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    /** {@inheritDoc} */
    @Override
    public boolean matches(CharSequence rawPassword, String encodedPassword) {
        // 1. Reject missing or malformed persisted digests without exposing format details.
        if (rawPassword == null || encodedPassword == null || !SHA256_HEX.matcher(encodedPassword).matches()) {
            return false;
        }
        // 2. Compare normalized hexadecimal bytes in constant time.
        byte[] actual = encode(rawPassword).getBytes(StandardCharsets.US_ASCII);
        byte[] expected = encodedPassword.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(actual, expected);
    }
}
