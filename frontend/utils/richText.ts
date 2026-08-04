const ALLOWED_RICH_TEXT_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'P', 'DIV', 'BR', 'UL', 'OL', 'LI']);
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const BLOCKED_HTML_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE']);

/** Removes executable markup and unsupported formatting from persisted rich text. */
export function sanitizeRichText(value: string): string {
  if (!value) return '';
  const parsed = new DOMParser().parseFromString(value, 'text/html');

  /** Cleans descendants before retaining, unwrapping, or removing their parent element. */
  function cleanChildren(parent: ParentNode): void {
    Array.from(parent.childNodes).forEach(child => {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const element = child as Element;
      const tagName = element.localName.toUpperCase();
      if (element.namespaceURI !== HTML_NAMESPACE || BLOCKED_HTML_TAGS.has(tagName)) {
        element.remove();
        return;
      }

      cleanChildren(element);
      if (ALLOWED_RICH_TEXT_TAGS.has(tagName)) {
        Array.from(element.attributes).forEach(attribute => element.removeAttribute(attribute.name));
      } else {
        element.replaceWith(...Array.from(element.childNodes));
      }
    });
  }

  cleanChildren(parsed.body);
  return parsed.body.innerHTML;
}

/** Returns whether sanitized rich text contains no user-visible characters. */
export function isRichTextEmpty(value: string): boolean {
  if (!value) return true;
  const parsed = new DOMParser().parseFromString(sanitizeRichText(value), 'text/html');
  return (parsed.body.textContent || '').trim().length === 0;
}

/** Converts safe rich text into a readable plain-text name for search, sorting, and accessibility. */
export function getRichTextPlainText(value: string): string {
  if (!value) return '';
  const parsed = new DOMParser().parseFromString(sanitizeRichText(value), 'text/html');
  parsed.body.querySelectorAll('br').forEach(element => element.replaceWith('\n'));
  parsed.body.querySelectorAll('p, div, li').forEach(element => element.append('\n'));
  return (parsed.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}
