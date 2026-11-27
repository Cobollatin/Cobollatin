import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

const site = process.env.PUBLIC_SITE_URL?.trim() || 'https://www.cobollatin.com';

export default defineConfig({
  site,
  output: 'static',
  integrations: [mdx()],
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'es'],
    routing: { prefixDefaultLocale: true },
  },
});
