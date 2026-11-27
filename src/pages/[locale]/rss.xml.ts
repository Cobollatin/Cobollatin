import type { APIRoute } from 'astro';
import { isLocale, locales } from '../../lib/i18n';
import { entrySlug, publishedPosts } from '../../lib/posts';
import { renderRss } from '../../lib/rss';

export function getStaticPaths() {
  return locales.map((locale) => ({ params: { locale } }));
}

export const GET: APIRoute = async ({ params, site }) => {
  if (!params.locale || !isLocale(params.locale)) {
    return new Response('Unknown locale', { status: 404 });
  }
  const locale = params.locale;
  const posts = await publishedPosts(locale);
  const xml = renderRss({
    locale,
    site: site ?? new URL('https://www.cobollatin.com'),
    posts: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      slug: entrySlug(post),
      publishedAt: post.data.publishedAt,
    })),
  });
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
