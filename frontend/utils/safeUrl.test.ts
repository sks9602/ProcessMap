import { describe, expect, it } from 'vitest';
import { getSafeNodeUrl } from './safeUrl';

describe('node URL allowlist', () => {
  it('allows only absolute HTTP and HTTPS URLs', () => {
    expect(getSafeNodeUrl('https://example.com/path')).toBe('https://example.com/path');
    expect(getSafeNodeUrl('http://example.com')).toBe('http://example.com/');
    expect(getSafeNodeUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeNodeUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(getSafeNodeUrl('mailto:user@example.com')).toBeNull();
    expect(getSafeNodeUrl('/relative-path')).toBeNull();
  });
});
