/** Returns an absolute node link only when it uses the explicit HTTP(S) allowlist. */
export function getSafeNodeUrl(value?: string): string | null {
  if (!value?.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}
