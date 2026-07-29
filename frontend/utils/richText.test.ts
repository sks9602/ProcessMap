import { describe, expect, it } from 'vitest';
import { getRichTextPlainText, isRichTextEmpty, sanitizeRichText } from './richText';

describe('Help rich text sanitization', () => {
  it('keeps supported formatting while removing executable markup and attributes', () => {
    expect(sanitizeRichText('<p class="external"><strong>Important</strong><script>alert(1)</script></p>')).toBe(
      '<p><strong>Important</strong></p>',
    );
  });

  it('detects markup without visible text as empty', () => {
    expect(isRichTextEmpty('<p><br></p>')).toBe(true);
    expect(isRichTextEmpty('<p>Help text</p>')).toBe(false);
  });

  it('removes SVG, MathML, and foreignObject elements regardless of their DOM class', () => {
    expect(sanitizeRichText('<p>Safe</p><svg onload="alert(1)"><foreignObject><div>Injected</div></foreignObject></svg>')).toBe('<p>Safe</p>');
    expect(sanitizeRichText('<math href="javascript:alert(1)"><mtext>Injected</mtext></math><p>Text</p>')).toBe('<p>Text</p>');
  });

  it('converts formatted names into searchable plain text while preserving line boundaries', () => {
    expect(getRichTextPlainText('<div><strong>Review</strong></div><div>Next line</div>')).toBe('Review\nNext line');
  });
});
