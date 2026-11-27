import { describe, expect, it } from 'vitest';
import { renderRss } from './rss';

const site = new URL('https://www.cobollatin.com');

describe('renderRss', () => {
  it.each([
    ['en', 'Writing', 'Writing by Cobollatin'],
    ['es', 'Escritos', 'Escritos de Cobollatin'],
  ] as const)('renders a %s RSS 2.0 channel with absolute item URLs', (locale, label, description) => {
    const xml = renderRss({
      locale, site,
      posts: [{
        title: 'A & B <C> "D"',
        description: "It's <useful> & concise",
        slug: 'story',
        publishedAt: new Date('2026-01-02T03:04:05Z'),
      }],
    });
    expect(xml).toContain('<rss version="2.0">');
    expect(xml).toContain(`<title>Cobollatin — ${label}</title>`);
    expect(xml).toContain(`<description>${description}</description>`);
    expect(xml).toContain(`<language>${locale}</language>`);
    expect(xml).toContain(`<link>https://www.cobollatin.com/${locale}/</link>`);
    expect(xml).toContain(`<link>https://www.cobollatin.com/${locale}/blog/story/</link>`);
    expect(xml).toContain(`<guid isPermaLink="true">https://www.cobollatin.com/${locale}/blog/story/</guid>`);
    expect(xml).toContain('<title>A &amp; B &lt;C&gt; &quot;D&quot;</title>');
    expect(xml).toContain('<description>It&apos;s &lt;useful&gt; &amp; concise</description>');
    expect(xml).toContain('<pubDate>Fri, 02 Jan 2026 03:04:05 GMT</pubDate>');
  });

  it('renders an empty channel without items', () => {
    const xml = renderRss({ locale: 'en', site, posts: [] });
    expect(xml).toContain('<channel>');
    expect(xml).not.toContain('<item>');
  });
});
