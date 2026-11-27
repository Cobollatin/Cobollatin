import { describe, expect, it } from 'vitest';
import { absoluteUrl, blogPostingJsonLd, personJsonLd, serializeJsonLd } from './json-ld';

describe('absoluteUrl', () => {
  it('keeps paths when no site is configured', () => expect(absoluteUrl('/en/blog/x/')).toBe('/en/blog/x/'));
  it('resolves paths against the site', () => expect(absoluteUrl('/en/', 'https://example.org')).toBe('https://example.org/en/'));
  it('leaves absolute URLs untouched', () => expect(absoluteUrl('https://a.test/p.png', 'https://example.org')).toBe('https://a.test/p.png'));
});

describe('blogPostingJsonLd', () => {
  const base = {
    headline: 'Title', description: 'Desc', url: '/en/blog/t/', inLanguage: 'en',
    datePublished: new Date('2026-01-01T00:00:00Z'), authors: [{ name: 'A', url: '/en/authors/a/' }, { name: 'B' }],
  };
  it('emits a BlogPosting with authors and dates', () => expect(blogPostingJsonLd(base)).toEqual({
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: 'Title', description: 'Desc',
    url: '/en/blog/t/', mainEntityOfPage: '/en/blog/t/', inLanguage: 'en',
    datePublished: '2026-01-01T00:00:00.000Z', dateModified: '2026-01-01T00:00:00.000Z',
    author: [{ '@type': 'Person', name: 'A', url: '/en/authors/a/' }, { '@type': 'Person', name: 'B' }],
  }));
  it('uses updatedAt for dateModified', () =>
    expect(blogPostingJsonLd({ ...base, dateModified: new Date('2026-02-01T00:00:00Z') }).dateModified).toBe('2026-02-01T00:00:00.000Z'));
});

describe('personJsonLd', () => {
  it('omits missing fields and dedupes sameAs', () => expect(personJsonLd({ name: 'A', sameAs: ['https://x.test', 'https://x.test'] }))
    .toEqual({ '@context': 'https://schema.org', '@type': 'Person', name: 'A', sameAs: ['https://x.test'] }));
  it('drops empty sameAs', () => expect(personJsonLd({ name: 'A', sameAs: [] })).not.toHaveProperty('sameAs'));
});

describe('serializeJsonLd', () => {
  it('cannot close the script element', () => {
    const out = serializeJsonLd({ name: '</script><b>&' });
    expect(out).not.toMatch(/[<>&]/);
    expect(JSON.parse(out)).toEqual({ name: '</script><b>&' });
  });
  it('escapes JS line separators', () => {
    const value = `a${String.fromCharCode(0x2028)}b`;
    const out = serializeJsonLd({ value });
    expect(out).toBe('{"value":"a\\u2028b"}');
    expect(JSON.parse(out)).toEqual({ value });
  });
});
