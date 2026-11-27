export function countText(text: string): { words: number; characters: number } {
  const trimmed = text.trim();
  return {
    words: trimmed ? (trimmed.match(/\S+/gu) ?? []).length : 0,
    characters: Array.from(text).length,
  };
}

export const WORDS_PER_MINUTE = 200;

export function readingMinutes(text: string, wordsPerMinute = WORDS_PER_MINUTE): number {
  return Math.max(1, Math.ceil(countText(text).words / wordsPerMinute));
}
