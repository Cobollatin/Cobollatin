import type { APIRoute } from 'astro';
import { locales, localePath } from '../lib/i18n';
import { entrySlug, publishedAuthors, publishedPosts } from '../lib/posts';

export const GET: APIRoute = async ({ site }) => {
  if (!site) throw new Error('The sitemap requires a configured site URL');

  const [posts, authors] = await Promise.all([publishedPosts(), publishedAuthors()]);
  const paths = locales.flatMap((locale) => [
    localePath(locale),
    ...['about/', 'blog/', 'authors/', 'tools/'].map((section) => localePath(locale, section)),
    ...authors.map((author) => localePath(locale, `authors/${author.id}/`)),
  ]);
  paths.push(...posts.map((post) => localePath(post.data.locale, `blog/${entrySlug(post)}/`)));

  const urls = paths.map((path) => `  <url><loc>${new URL(path, site).toString()}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
