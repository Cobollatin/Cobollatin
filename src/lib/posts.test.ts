import { describe, expect, it } from 'vitest';
import { adjacentEntries, entrySlug, translatedPath, validateEntries, type DatedEntry, type RoutableEntry } from './content-routes';

const entry = (id: string, locale: 'en' | 'es', translationKey?: string, draft = false) => ({
  id, data: { locale, translationKey, draft },
}) as RoutableEntry;

describe('authored content routes', () => {
  it('creates translated paths from the counterpart slug', () => {
    const en = entry('en/about-us', 'en', 'about');
    const es = entry('es/sobre-nosotros', 'es', 'about');
    expect(entrySlug(en)).toBe('about-us');
    expect(translatedPath(en, [en, es], 'pages', 'es')).toBe('/es/pages/sobre-nosotros/');
  });
  it('has no counterpart route when a translation is absent', () => {
    expect(translatedPath(entry('en/story', 'en', 'story'), [], 'blog', 'es')).toBeUndefined();
  });
  it('rejects locale mismatch, duplicate routes and translation keys', () => {
    expect(() => validateEntries([entry('es/story', 'en')], 'posts')).toThrow('folder locale');
    expect(() => validateEntries([entry('en/story', 'en'), entry('en/story.mdx', 'en')], 'posts')).toThrow('duplicate route');
    expect(() => validateEntries([entry('en/a', 'en', 'key'), entry('en/b', 'en', 'key')], 'posts')).toThrow('duplicate translation key');
  });
  it('rejects invalid and reserved slugs even in drafts', () => {
    expect(() => validateEntries([entry('en/Bad Name', 'en', undefined, true)], 'pages')).toThrow('lowercase');
    expect(() => validateEntries([entry('en/index', 'en')], 'posts')).toThrow('lowercase');
    expect(() => validateEntries([entry('en/topic/nested', 'en')], 'posts')).toThrow('lowercase');
  });
});

const dated = (id: string, locale: 'en' | 'es', publishedAt: string, draft = false) => ({
  id, data: { locale, draft, publishedAt: new Date(publishedAt) },
}) as DatedEntry;

describe('adjacent posts', () => {
  const first = dated('en/first', 'en', '2026-01-01');
  const second = dated('en/second', 'en', '2026-02-01');
  const third = dated('en/third', 'en', '2026-03-01');
  const spanish = dated('es/medio', 'es', '2026-01-15');
  const draft = dated('en/draft', 'en', '2026-02-15', true);
  const all = [third, spanish, draft, first, second];
  it('orders by publishedAt within the same locale', () => {
    expect(adjacentEntries(second, all)).toEqual({ previous: first, next: third });
    expect(adjacentEntries(first, all)).toEqual({ previous: undefined, next: second });
    expect(adjacentEntries(third, all)).toEqual({ previous: second, next: undefined });
    expect(adjacentEntries(spanish, all)).toEqual({ previous: undefined, next: undefined });
  });
  it('breaks date ties by id', () => {
    const a = dated('en/a', 'en', '2026-01-01');
    const b = dated('en/b', 'en', '2026-01-01');
    expect(adjacentEntries(a, [b, a])).toEqual({ previous: undefined, next: b });
  });
  it('returns nothing for an entry outside the list', () => expect(adjacentEntries(draft, [first])).toEqual({}));
});
