import { describe, expect, it } from 'vitest';
import { generateId } from './id';

describe('generateId', () => {
  /** Prevents rapid Process Map and Object duplication from reusing aggregate identifiers. */
  it('returns unique identifiers across a tight generation loop', () => {
    const ids = Array.from({ length: 5000 }, () => generateId('node'));

    expect(new Set(ids)).toHaveLength(ids.length);
    expect(ids.every(id => id.startsWith('node-'))).toBe(true);
  });
});
