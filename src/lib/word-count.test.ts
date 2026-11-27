import { describe, expect, it } from 'vitest';
import { countText, readingMinutes } from './word-count';

describe('countText', () => {
  it('handles blank input', () => expect(countText('  ')).toEqual({ words: 0, characters: 2 }));
  it('counts Unicode characters and separated words', () =>
    expect(countText('Hola  mundo 🌍')).toEqual({ words: 3, characters: 13 }));
});

describe('readingMinutes', () => {
  it('rounds up to at least one minute', () => {
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes('one two three')).toBe(1);
    expect(readingMinutes(Array(201).fill('word').join(' '))).toBe(2);
  });
  it('accepts a custom reading speed', () => expect(readingMinutes('a b c d', 2)).toBe(2));
});
