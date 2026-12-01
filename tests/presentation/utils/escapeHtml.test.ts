import { escapeHtml } from '@presentation/utils/escapeHtml';
import { describe, expect, it } from 'vitest';

describe('escapeHtml', () => {
  it('turns every character that can open markup or an attribute into an entity', () => {
    expect(escapeHtml(`<a href="x">&</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });

  it('escapes an ampersand once, not again inside the entities it writes', () => {
    expect(escapeHtml('<&')).toBe('&lt;&amp;');
  });

  it('leaves plain text alone', () => {
    expect(escapeHtml('ibuprofeno')).toBe('ibuprofeno');
  });
});
