/** Minimal schema.org JSON-LD builders. Pure and dependency-free. */
export type JsonLd = Record<string, unknown>;

/** Resolve a path or URL against the configured site; keeps root-relative paths when no site is set. */
export function absoluteUrl(value: string, site?: URL | string): string {
  if (/^https?:\/\//.test(value) || !site) return value;
  return new URL(value, site).toString();
}

interface PersonInput { name: string; url?: string; description?: string; image?: string; sameAs?: string[] }

export function personJsonLd({ name, url, description, image, sameAs }: PersonInput): JsonLd {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name,
    url,
    description,
    image,
    sameAs: sameAs?.length ? [...new Set(sameAs)] : undefined,
  });
}

interface BlogPostingInput {
  headline: string;
  description: string;
  url: string;
  inLanguage: string;
  datePublished: Date;
  dateModified?: Date;
  authors: { name: string; url?: string }[];
}

export function blogPostingJsonLd(input: BlogPostingInput): JsonLd {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: input.headline,
    description: input.description,
    url: input.url,
    mainEntityOfPage: input.url,
    inLanguage: input.inLanguage,
    datePublished: input.datePublished.toISOString(),
    dateModified: (input.dateModified ?? input.datePublished).toISOString(),
    author: input.authors.map(({ name, url }) => compact({ '@type': 'Person', name, url })),
  });
}

const unsafeScriptChars = new RegExp(`[<>&${String.fromCharCode(0x2028, 0x2029)}]`, 'g');

/** Serialize for a <script type="application/ld+json"> body, escaping characters that could close the tag. */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(unsafeScriptChars, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function compact(value: JsonLd): JsonLd {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined));
}
