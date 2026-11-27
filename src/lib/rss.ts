import type { Locale } from './i18n';

export interface RssPost {
  title: string;
  description: string;
  slug: string;
  publishedAt: Date;
}

function escapeXml(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
    };
    return entities[character] ?? '';
  });
}

export function renderRss({ locale, site, posts }: {
  locale: Locale;
  site: URL;
  posts: readonly RssPost[];
}): string {
  const home = new URL(`/${locale}/`, site).toString();
  const title = locale === 'es' ? 'Cobollatin — Escritos' : 'Cobollatin — Writing';
  const description = locale === 'es' ? 'Escritos de Cobollatin' : 'Writing by Cobollatin';
  const items = posts.map((post) => {
    const link = escapeXml(new URL(`/${locale}/blog/${post.slug}/`, site).toString());
    return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${link}</link>
      <description>${escapeXml(post.description)}</description>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${post.publishedAt.toUTCString()}</pubDate>
    </item>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(title)}</title>
    <link>${escapeXml(home)}</link>
    <description>${escapeXml(description)}</description>
    <language>${locale}</language>${items ? `\n${items}` : ''}
  </channel>
</rss>\n`;
}
