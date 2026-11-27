import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { auditDist } from './check-dist.mjs';

const root = process.cwd();
const site = 'https://www.cobollatin.com';
const fixtures = new Map([
  ['src/content/authors/fixture-author.json', '{"name":"Fixture Author","picture":"/authors/fixture.svg","links":[{"label":"Portfolio","url":"https://example.org"}]}\n'],
  ['public/authors/fixture.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><circle cx="40" cy="40" r="40" fill="#525252"/></svg>\n'],
  ['src/content/posts/en/route-fixture.mdx', `---\ntitle: Route fixture\ndescription: Synthetic route test.\npublishedAt: 2026-01-01\nlocale: en\nauthors: [fixture-author]\ntranslationKey: route-fixture\n---\n\nPublished **MDX** fixture.\n`],
  ['src/content/posts/es/ruta-fixture.mdx', `---\ntitle: Prueba de ruta\ndescription: Prueba sintética.\npublishedAt: 2026-01-01\nlocale: es\nauthors: [fixture-author]\ntranslationKey: route-fixture\n---\n\nContenido **MDX** publicado. ¿El pingüino pidió más café en el menú del año? ¡Sí!\n`],
  ['src/content/posts/en/english-only-fixture.mdx', `---\ntitle: English only fixture\ndescription: Fallback test.\npublishedAt: 2026-01-02\nlocale: en\nauthors: [fixture-author]\n---\n\nEnglish fallback fixture.\n`],
  ['src/content/pages/en/page-fixture.mdx', `---\ntitle: Page fixture\ndescription: Synthetic page test.\nlocale: en\nauthors: [fixture-author]\n---\n\nPublished **page** fixture.\n`],
  ['src/content/posts/en/draft-fixture.mdx', `---\ntitle: Draft fixture\ndescription: Exclusion test.\npublishedAt: 2026-01-01\nlocale: en\nauthors: [sample]\ndraft: true\n---\n\nThis must stay unpublished.\n`],
]);

function build() {
  return spawnSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build'], {
    cwd: root, encoding: 'utf8', timeout: 120_000,
    env: { ...process.env, PUBLIC_SITE_URL: site },
  });
}
function page(path) {
  return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(join(root, 'dist', path, 'index.html')));
}
function feed(locale) { return readFileSync(join(root, 'dist', locale, 'rss.xml'), 'utf8'); }
function stylesheets(html) {
  const hrefs = [...html.matchAll(/<link rel="stylesheet" href="(\/[^"]+\.css)"/g)].map((match) => match[1]);
  const inline = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]);
  return [...hrefs.map((href) => readFileSync(join(root, 'dist', href), 'utf8')), ...inline].join('\n');
}
function mediaBlock(css, width) {
  const start = css.search(new RegExp(String.raw`@media\s*\((?:max-width:\s*${width}px|width\s*<=\s*${width}px)\)\s*\{`));
  if (start < 0) return undefined;
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(css.indexOf('{', start) + 1, i);
  }
  return undefined;
}
function rule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, String.raw`\s*`);
  return css.match(new RegExp(String.raw`(?:^|[},])\s*${escaped}\s*\{([^}]*)\}`))?.[1];
}

try {
  for (const [path, body] of fixtures) {
    const target = join(root, path);
    assert(!existsSync(target), `Refusing to replace ${path}`);
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, body, { flag: 'wx' });
  }
  const result = build();
  assert.equal(result.status, 0, `fixture build failed:\n${result.stdout}\n${result.stderr}`);
  const notFound = readFileSync(join(root, 'dist/404.html'), 'utf8');
  assert.match(notFound, /<html lang="en" data-theme="dark"[^>]*>/);
  assert.match(notFound, /Page not found/);
  assert.match(notFound, /id="theme-toggle"[^>]*aria-pressed="true"/);
  assert.match(notFound, /cobollatin-theme/);
  assert.match(notFound, /meta\[name="theme-color"\]/);
  for (const [locale, labels] of [
    ['en', ['Writing', 'Tools', 'Authors', 'About']],
    ['es', ['Escritos', 'Herramientas', 'Autores', 'Acerca de']],
  ]) {
    assert(notFound.includes(`href="/${locale}/"`));
    for (const [index, section] of ['blog', 'tools', 'authors', 'about'].entries()) {
      assert.match(notFound, new RegExp(`href="/${locale}/${section}/"[^>]*><span[^>]*>${labels[index]}</span>`));
    }
  }
  const postHead = page('en/blog/route-fixture').split('</head>')[0];
  assert(postHead.includes(`<link rel="canonical" href="${site}/en/blog/route-fixture/"`));
  assert(postHead.includes(`<link rel="alternate" hreflang="en" href="${site}/en/blog/route-fixture/"`));
  assert(postHead.includes(`<link rel="alternate" hreflang="es" href="${site}/es/blog/ruta-fixture/"`));
  assert(postHead.includes(`<link rel="alternate" hreflang="x-default" href="${site}/en/blog/route-fixture/"`));
  assert(postHead.includes('<meta property="og:title" content="Route fixture · Cobollatin"'));
  assert(postHead.includes(`<meta property="og:url" content="${site}/en/blog/route-fixture/"`));
  assert(postHead.includes('<meta property="og:description" content="Synthetic route test."'));
  assert(postHead.includes('<meta name="twitter:card" content="summary"'));
  assert(postHead.includes('<meta name="twitter:title" content="Route fixture · Cobollatin"'));
  assert(postHead.includes('<meta name="twitter:description" content="Synthetic route test."'));
  const englishOnlyHead = page('en/blog/english-only-fixture').split('</head>')[0];
  assert(!englishOnlyHead.includes('hreflang="es"'));
  assert(englishOnlyHead.includes(`hreflang="x-default" href="${site}/en/blog/english-only-fixture/"`));
  const sitemap = readFileSync(join(root, 'dist/sitemap.xml'), 'utf8');
  const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.equal(sitemapUrls.length, new Set(sitemapUrls).size);
  for (const path of ['/en/', '/es/', '/en/about/', '/es/tools/', '/en/authors/adrian-marquina/', '/es/authors/fixture-author/', '/en/blog/route-fixture/', '/es/blog/ruta-fixture/']) {
    assert(sitemapUrls.includes(`${site}${path}`), `Sitemap missing ${path}`);
  }
  assert(!sitemapUrls.some((url) => url.includes('/pages/') || url.endsWith('/pages/') || url.includes('draft-fixture') || url.includes('/authors/sample/')));
  assert(readFileSync(join(root, 'dist/robots.txt'), 'utf8').includes(`Sitemap: ${site}/sitemap.xml`));
  assert.match(page('en/blog/route-fixture'), /Published <strong>MDX<\/strong> fixture/);
  assert.match(page('es/blog/ruta-fixture'), /Contenido <strong>MDX<\/strong> publicado/);
  assert.match(page('es/blog/ruta-fixture'), /<meta charset="utf-8"/);
  assert.match(page('es/blog/ruta-fixture'), /¿El pingüino pidió más café en el menú del año\? ¡Sí!/);
  assert.match(page('en/blog/route-fixture'), /value="\/es\/blog\/ruta-fixture\/"/);
  assert.match(page('en/pages/page-fixture'), /value="\/es\/"/);
  assert.match(page('en/pages/page-fixture'), /No translation; opens the home page/);
  assert.match(page('en/blog'), /Route fixture/);
  assert.match(page('en/pages'), /Page fixture/);
  assert.match(page('en'), /Nash Calculator: finding best responses in a payoff matrix/);
  for (const [locale, other, title, fixtureTitle, fixtureSlug] of [
    ['en', 'es', 'Writing', 'Route fixture', 'route-fixture'],
    ['es', 'en', 'Escritos', 'Prueba de ruta', 'ruta-fixture'],
  ]) {
    const xml = feed(locale);
    assert.match(xml, /<rss version="2\.0">/);
    assert(xml.includes(`<title>Cobollatin — ${title}</title>`));
    assert(xml.includes(`<language>${locale}</language>`));
    assert(xml.includes(`<link>https://www.cobollatin.com/${locale}/blog/${fixtureSlug}/</link>`));
    assert(xml.includes(`<title>${fixtureTitle}</title>`));
    assert(!xml.includes('Draft fixture'));
    assert(!xml.includes(other === 'es' ? 'Prueba de ruta' : 'Route fixture'));
    assert(page(locale).includes(`rel="alternate" type="application/rss+xml" title="Cobollatin — ${title}" href="/${locale}/rss.xml"`));
    assert(page(`${locale}/blog/${fixtureSlug}`).includes(`href="/${locale}/rss.xml"`));
  }
  assert.match(page('en/blog'), /Python to MIPS Compiler: from a small language to assembly/);
  assert.match(page('en'), /href="\/en\/authors\/"[^>]*><span>Authors<\/span>/);
  assert.match(page('es'), /href="\/es\/authors\/"[^>]*><span>Autores<\/span>/);
  for (const [locale, labels, aboutText] of [
    ['en', ['Home', 'Writing', 'Authors', 'Tools', 'About'], "I'm Cobollatin. I do maths and software."],
    ['es', ['Inicio', 'Escritos', 'Autores', 'Herramientas', 'Acerca de'], 'Soy Cobollatin. Me dedico a las matemáticas y al software.'],
  ]) {
    const home = page(locale);
    const about = page(`${locale}/about`);
    const nav = home.match(/<nav class="site-nav" aria-label="[^"]+">([\s\S]*?)<\/nav>/)?.[1];
    const directory = home.match(/<nav class="home-directory"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert(nav, `${locale} header navigation missing`);
    assert(directory, `${locale} home directory missing`);
    assert.deepEqual([...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((match) => [match[1], match[2]]),
      ['','blog/','authors/','tools/','about/'].map((path, i) => [`/${locale}/${path}`, labels[i]]));
    assert.deepEqual([...directory.matchAll(/<a href="([^"]+)"[^>]*><span>([^<]+)<\/span>/g)].map((match) => [match[1], match[2]]),
      ['blog/','authors/','tools/','about/'].map((path, i) => [`/${locale}/${path}`, labels[i + 1]]));
    assert.doesNotMatch(home, new RegExp(`href="/${locale}/pages/`));
    assert(about.includes(aboutText));
    assert.doesNotMatch(about, /Adrian Marquina/);
    assert.match(about, new RegExp(`value="/${locale === 'en' ? 'es' : 'en'}/about/"`));
    for (const section of ['blog', 'tools']) {
      assert(about.includes(`href="/${locale}/${section}/"`));
    }
    assert(about.includes('href="https://github.com/Cobollatin" target="_blank" rel="noopener noreferrer"'));
    assert(about.includes('href="https://www.linkedin.com/in/cobollatin" target="_blank" rel="noopener noreferrer"'));
    assert(about.includes('href="https://www.reddit.com/user/Cobollatin_/" target="_blank" rel="noopener noreferrer"'));
    assert(about.includes('href="mailto:inbox@cobollatin.com">inbox@cobollatin.com</a>'));
    assert.doesNotMatch(about, /publishing space|project directory|espacio de publicación|directorio de proyectos/i);
    assert.match(about, new RegExp(`href="/${locale}/about/" aria-current="page"`));
  }
  const css = stylesheets(page('en'));
  assert.equal(stylesheets(page('es/blog')), css, 'header stylesheet differs between pages');
  const mobile = mediaBlock(css, 480);
  assert(mobile, 'mobile (<=480px) header media query missing');
  const mobileHeader = rule(mobile, '.site-header');
  assert.match(mobileHeader ?? '', /display:\s*grid/);
  assert.match(mobileHeader ?? '', /grid-template-areas:\s*"brand controls"\s*"nav nav"/);
  const mobileNav = rule(mobile, '.site-header .site-nav');
  assert.match(mobileNav ?? '', /grid-area:\s*nav/);
  assert.match(mobileNav ?? '', /flex-wrap:\s*wrap/);
  assert.match(mobileNav ?? '', /overflow:\s*visible/);
  assert.match(rule(mobile, '.site-header .site-nav a') ?? '', /min-height:\s*44px/);
  assert.match(rule(mobile, '.header-controls') ?? '', /grid-area:\s*controls/);
  assert.match(rule(mobile, '.locale-control select,.theme-toggle') ?? rule(mobile, '.locale-control select, .theme-toggle') ?? '', /min-height:\s*44px/);
  assert.match(rule(mobile, '.site-header .site-nav a[aria-current="page"]') ?? rule(mobile, '.site-header .site-nav a[aria-current=page]') ?? '', /text-decoration/);
  assert.match(rule(css, ':focus-visible') ?? '', /outline:\s*2px solid var\(--focus\)/);
  assert.match(rule(css, ':focus:not(:focus-visible)') ?? '', /outline:\s*none/);
  assert.match(css, /\.site-nav a:focus-visible\s*,\s*\.brand:focus-visible/);
  assert.match(css, /\.locale-control select:focus-visible\s*,\s*\.theme-toggle:focus-visible\s*\{[^}]*border-color:\s*var\(--interactive-line\)/);
  for (const locale of ['en', 'es']) {
    const html = page(locale);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1"/);
    assert.match(html, /<a class="skip" href="#main">/);
    assert.match(html, /<main id="main">/);
    assert.match(html, /<button class="theme-toggle"[^>]*aria-label="[^"]+"/);
  }
  console.log('Static fixture build: mobile header layout (<=480px) and focus-visible styles passed.');
  assert.match(page('en/authors'), /Fixture Author/);
  assert.match(page('es/authors'), /Fixture Author/);
  assert.match(page('en/authors'), /src="\/authors\/fixture\.svg"/);
  assert.match(page('en/authors'), /href="https:\/\/example\.org"[^>]*>Portfolio<\/a>/);
  assert.match(page('en/authors'), /Adrian Marquina/);
  assert.match(page('es/authors'), /Adrian Marquina/);
  assert.doesNotMatch(page('en/authors'), /Example Author \(sample\)/);
  assert.match(page('en/authors/adrian-marquina'), /Adrian Marquina/);
  assert.match(page('es/authors/adrian-marquina'), /Adrian Marquina/);
  assert.match(page('en/blog/corpuslens'), /CorpusLens: finding a passage when you remember the idea/);
  assert.match(page('es/blog/corpuslens'), /CorpusLens: encontrar un pasaje a partir de una idea/);
  assert.match(page('en/blog/corpuslens'), /value="\/es\/blog\/corpuslens\/"/);
  assert.match(page('es/blog/corpuslens'), /value="\/en\/blog\/corpuslens\/"/);
  assert.match(page('en/blog/corpuslens'), /https:\/\/corpuslens\.cobollatin\.com\/en/);
  assert.match(page('es/blog/corpuslens'), /https:\/\/corpuslens\.cobollatin\.com\/es/);
  assert.match(page('en/blog/corpuslens'), /https:\/\/github\.com\/Cobollatin\/CorpusLens/);
  assert.match(page('en/blog'), /CorpusLens: finding a passage when you remember the idea/);
  assert.match(page('es/blog'), /CorpusLens: encontrar un pasaje a partir de una idea/);
  for (const [locale, title, counterpart] of [
    ['en', 'Some open source contributions I did a while ago', 'es'],
    ['es', 'Algunas contribuciones open source que hice hace un tiempo', 'en'],
  ]) {
    const post = page(`${locale}/blog/open-source-contributions`);
    assert(post.includes(title));
    assert(page(`${locale}/blog`).includes(title));
    assert(page(`${locale}/authors/adrian-marquina`).includes(`href="/${locale}/blog/open-source-contributions/"`));
    assert(post.includes(`value="/${counterpart}/blog/open-source-contributions/"`));
    for (const repository of ['cieslarmichal/faker-cxx', 'stoneharry/WoW-Spell-Editor']) {
      assert(post.includes(`href="https://github.com/${repository}"`));
    }
    for (const [repository, numbers] of [
      ['cieslarmichal/faker-cxx', [1003, 1004]],
      ['stoneharry/WoW-Spell-Editor', [211, 212]],
    ]) {
      for (const number of numbers) {
        assert(post.includes(`href="https://github.com/${repository}/pull/${number}"`));
      }
    }
  }
  assert.match(page('en/tools'), /href="https:\/\/corpuslens\.cobollatin\.com\/en" target="_blank" rel="noopener"/);
  assert.match(page('es/tools'), /href="https:\/\/corpuslens\.cobollatin\.com\/es" target="_blank" rel="noopener"/);
  assert.match(page('en/authors/adrian-marquina'), /href="\/en\/blog\/corpuslens\/"/);
  assert.match(page('es/authors/adrian-marquina'), /href="\/es\/blog\/corpuslens\/"/);
  assert.match(page('en/authors/adrian-marquina'), /href="https:\/\/corpuslens\.cobollatin\.com\/en"/);
  assert.match(page('es/authors/adrian-marquina'), /href="https:\/\/corpuslens\.cobollatin\.com\/es"/);
  for (const locale of ['en', 'es']) {
    const corpusLink = `href="https://corpuslens.cobollatin.com/${locale}" target="_blank" rel="noopener"`;
    assert(page(locale).includes(corpusLink));
    assert(page(`${locale}/authors/adrian-marquina`).includes(corpusLink));
  }
  for (const [slug, enTitle, esTitle, repository] of [
    ['nash-calculator', 'Nash Calculator: finding best responses in a payoff matrix', 'Calculadora de Nash: mejores respuestas en una matriz de pagos', 'Nash-Calculator'],
    ['python-to-mips-compiler', 'Python to MIPS Compiler: from a small language to assembly', 'Compilador de Python a MIPS: del código a las instrucciones', 'python-to-mips-compiler'],
  ]) {
    const url = `https://github.com/Cobollatin/${repository}`;
    assert.match(page(`en/blog/${slug}`), new RegExp(enTitle));
    assert.match(page(`es/blog/${slug}`), new RegExp(esTitle));
    assert.match(page(`en/blog/${slug}`), new RegExp(`value="/es/blog/${slug}/"`));
    assert.match(page(`es/blog/${slug}`), new RegExp(`value="/en/blog/${slug}/"`));
    for (const locale of ['en', 'es']) {
      const externalLink = `href="${url}" target="_blank" rel="noopener"`;
      assert(page(`${locale}/tools`).includes(externalLink));
      assert(page(locale).includes(externalLink));
      assert(page(`${locale}/authors/adrian-marquina`).includes(`href="/${locale}/blog/${slug}/"`));
      assert(page(`${locale}/authors/adrian-marquina`).includes(externalLink));
    }
  }
  assert.match(page('en/authors/adrian-marquina'), /class="author-avatar author-avatar-large"/);
  assert.match(page('en/authors/adrian-marquina'), /src="https:\/\/avatars\.githubusercontent\.com\/u\/40482066\?v=4"/);
  assert.match(page('en/authors/adrian-marquina'), /href="https:\/\/www\.linkedin\.com\/in\/cobollatin" target="_blank" rel="noopener noreferrer"/);
  assert(!existsSync(join(root, 'dist/en/authors/sample/index.html')));
  assert.match(page('en/authors/fixture-author'), /href="\/en\/blog\/route-fixture\/"/);
  assert.match(page('en/authors/fixture-author'), /src="\/authors\/fixture\.svg"/);
  assert.match(page('en/authors/fixture-author'), /href="https:\/\/example\.org"[^>]*>Portfolio<\/a>/);
  assert.match(page('es/authors/fixture-author'), /href="\/es\/blog\/ruta-fixture\/"/);
  assert.match(page('es/authors/fixture-author'), /href="\/en\/blog\/english-only-fixture\/"/);
  assert.doesNotMatch(page('es/authors/fixture-author'), /href="\/en\/blog\/route-fixture\/"/);
  assert.match(page('es/authors/fixture-author'), /href="\/en\/pages\/page-fixture\/"/);
  assert.match(page('en/authors/fixture-author'), /value="\/es\/authors\/fixture-author\/"/);
  assert.match(page('en/blog/route-fixture'), /href="\/en\/authors\/"[^>]*>Authors<\/a>/);
  assert.doesNotMatch(page('en'), /Curious work|Find your way in|first piece is still/);
  assert.doesNotMatch(page('en/tools'), /word-counter|Word counter/);
  assert(!existsSync(join(root, 'dist/en/tools/word-counter/index.html')));
  assert(!existsSync(join(root, 'dist/en/blog/draft-fixture/index.html')));
  assert.doesNotMatch(page('en/blog'), /Draft fixture/);
  assert.doesNotMatch(page('en'), /Draft fixture/);
  for (const [path, minutes] of [['en/blog/route-fixture', '1 min read'], ['es/blog/ruta-fixture', '1 min de lectura']]) {
    assert(page(path).includes(`<span class="reading-time">${minutes}</span>`), `${path} reading time`);
    assert(page(path.replace(/\/[^/]+$/, '')).includes(`<span class="reading-time">${minutes}</span>`), `${path} index reading time`);
  }
  assert.match(page('en/blog/route-fixture'), /href="\/en\/authors\/fixture-author\/"[^>]*>Fixture Author<\/a>/);
  assert.match(page('es/blog/ruta-fixture'), /href="\/es\/authors\/fixture-author\/"[^>]*>Fixture Author<\/a>/);
  assert.match(page('en/blog/corpuslens'), /href="\/en\/authors\/adrian-marquina\/"[^>]*>Adrian Marquina<\/a>/);
  const postNav = (path) => page(path).match(/<nav class="post-nav" aria-label="([^"]+)">([\s\S]*?)<\/nav>/);
  const navLinks = (path) => [...postNav(path)[2].matchAll(/<a [^>]*href="([^"]+)" rel="(prev|next)"><span>([^<]+)<\/span>/g)].map((m) => [m[2], m[1], m[3]]);
  assert.equal(postNav('en/blog/route-fixture')[1], 'More writing');
  assert.deepEqual(navLinks('en/blog/route-fixture'), [['next', '/en/blog/english-only-fixture/', 'Next post']]);
  assert.deepEqual(navLinks('en/blog/english-only-fixture'), [['prev', '/en/blog/route-fixture/', 'Previous post'], ['next', '/en/blog/corpuslens/', 'Next post']]);
  assert.equal(postNav('es/blog/ruta-fixture')[1], 'Más escritos');
  assert.deepEqual(navLinks('es/blog/ruta-fixture'), [['next', '/es/blog/corpuslens/', 'Escrito siguiente']]);
  assert.deepEqual(navLinks('es/blog/corpuslens'), [['prev', '/es/blog/ruta-fixture/', 'Escrito anterior'], ['next', '/es/blog/nash-calculator/', 'Escrito siguiente']]);
  assert.doesNotMatch(postNav('es/blog/corpuslens')[2], /href="\/en\//);
  assert.doesNotMatch(page('en/blog/english-only-fixture'), /draft-fixture/);
  const jsonLd = (path) => [...page(path).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert(existsSync(join(root, 'dist/favicon.svg')), 'favicon.svg missing from dist');
  for (const path of ['en', 'es/about', 'en/blog/route-fixture', 'en/authors/adrian-marquina']) {
    assert(page(path).includes('<link rel="icon" href="/favicon.svg" type="image/svg+xml">'), `${path} favicon link`);
  }
  assert(readFileSync(join(root, 'dist/index.html'), 'utf8').includes('<link rel="icon" href="/favicon.svg" type="image/svg+xml">'), 'root favicon link');
  const [posting, ...extraPosting] = jsonLd('en/blog/route-fixture');
  assert.equal(extraPosting.length, 0);
  assert.equal(posting['@context'], 'https://schema.org');
  assert.equal(posting['@type'], 'BlogPosting');
  assert.equal(posting.headline, 'Route fixture');
  assert.equal(posting.description, 'Synthetic route test.');
  assert.equal(posting.inLanguage, 'en');
  assert.equal(posting.datePublished, '2026-01-01T00:00:00.000Z');
  assert.match(posting.url, /\/en\/blog\/route-fixture\/$/);
  assert.deepEqual(posting.author.map((a) => [a['@type'], a.name]), [['Person', 'Fixture Author']]);
  assert.match(posting.author[0].url, /\/en\/authors\/fixture-author\/$/);
  assert.equal(jsonLd('es/blog/ruta-fixture')[0].inLanguage, 'es');
  const [person] = jsonLd('en/authors/fixture-author');
  assert.equal(person['@type'], 'Person');
  assert.equal(person.name, 'Fixture Author');
  assert.match(person.image, /\/authors\/fixture\.svg$/);
  assert.deepEqual(person.sameAs, ['https://example.org']);
  assert.equal(jsonLd('en/authors/adrian-marquina')[0].name, 'Adrian Marquina');
  for (const path of ['en', 'en/blog', 'en/authors', 'en/about']) assert.equal(jsonLd(path).length, 0, `${path} has no JSON-LD`);
  const audit = auditDist(join(root, 'dist'));
  assert(audit.pages >= 20 && audit.links > 0, `dist audit saw ${audit.pages} pages, ${audit.links} links`);
  assert.deepEqual(audit.violations, [], 'dist audit violations');
  console.log(`Dist audit: ${audit.pages} pages, ${audit.links} internal links, 0 violations.`);
  const bad = mkdtempSync(join(tmpdir(), 'check-dist-'));
  try {
    const head = '<meta name="description" content="d"><title>T</title>';
    const body = '<a class="skip" href="#main">Skip</a><main id="main"><h1>H</h1>';
    const pages = {
      'ok/index.html': `<html lang="en"><head>${head}</head><body>${body}<a href="/missing/">x</a><a href="/ok/#nowhere">y</a><a href="#main">top</a><img src="/ok/"><a href="https://e.org" target="_blank">e</a><a href="https://e.org" target="_blank" rel="noopener">fine</a></main></body></html>`,
      'bare/index.html': '<html><head><title> </title></head><body><a href="/ok/">first</a><a class="skip" href="#content">Skip</a><main><h1>A</h1><h1>B</h1></main></body></html>',
      'noskip/index.html': `<html lang="en"><head>${head}<script>"<h1>"</script></head><body><main id="main"><!-- <h1> --></main></body></html>`,
    };
    for (const [path, html] of Object.entries(pages)) { mkdirSync(join(bad, path, '..'), { recursive: true }); writeFileSync(join(bad, path), html); }
    const rules = (page) => auditDist(bad).violations.filter((v) => v.page === page).map((v) => v.rule).sort();
    assert.deepEqual(rules('ok/index.html'), ['broken-link', 'broken-link', 'img-alt', 'noopener']);
    assert.deepEqual(rules('bare/index.html'), ['broken-link', 'html-lang', 'main-landmark', 'meta-description', 'single-h1', 'skip-link', 'skip-link', 'title']);
    assert.deepEqual(rules('noskip/index.html'), ['single-h1', 'skip-link']);
  } finally {
    rmSync(bad, { recursive: true, force: true });
  }
  console.log('Dist audit: synthetic violations detected for every rule.');
  console.log('Static fixture build: published MDX post/page, author and About routes, navigation, counterpart, home fallback, and draft exclusion passed.');
  const invalid = join(root, 'src/content/posts/en/invalid-author-fixture.mdx');
  assert(!existsSync(invalid), 'Refusing to replace invalid author fixture');
  fixtures.set('src/content/posts/en/invalid-author-fixture.mdx', '---\ntitle: Invalid author fixture\ndescription: Validation test.\npublishedAt: 2026-01-01\nlocale: en\nauthors: [missing-fixture-author]\n---\n\nInvalid reference.\n');
  writeFileSync(invalid, fixtures.get('src/content/posts/en/invalid-author-fixture.mdx'), { flag: 'wx' });
  const rejected = build();
  assert.notEqual(rejected.status, 0, 'Build accepted a missing author reference');
  assert.match(`${rejected.stdout}\n${rejected.stderr}`, /missing-fixture-author|unknown author/);
  console.log('Static fixture build: missing author reference rejected.');
} finally {
  for (const path of fixtures.keys()) {
    const target = join(root, path);
    if (existsSync(target)) unlinkSync(target);
  }
}
