// Zero-dependency audit of every built HTML page in dist/.
// Usage: node scripts/check-dist.mjs [distDir]   (exits 1 on violations)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAG = /<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*\/?>/g;
const ATTR = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const LINK_ATTRS = { a: 'href', link: 'href', img: 'src', script: 'src', source: 'src', option: 'value' };

function decode(value) {
  return value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function attrs(raw) {
  const out = {};
  for (const m of raw.matchAll(ATTR)) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  return out;
}

/** Parse tags outside comments and raw-text elements (script/style bodies are skipped). */
export function parseTags(html) {
  const source = html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/gi, '$1$3');
  return [...source.matchAll(TAG)].map((m) => ({ name: m[1].toLowerCase(), attrs: attrs(m[2]), index: m.index }));
}

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

function isInternal(url) {
  return url !== '' && !/^[a-z][a-z\d+.-]*:/i.test(url) && !url.startsWith('//');
}

function resolveTarget(distDir, pathname) {
  const clean = decodeURIComponent(pathname).replace(/^\/+/, '');
  const candidates = pathname.endsWith('/')
    ? [join(clean, 'index.html')]
    : [clean, join(clean, 'index.html'), `${clean}.html`];
  return candidates.map((c) => join(distDir, c)).find((p) => existsSync(p) && statSync(p).isFile());
}

/** Audit a built site. Returns { pages, links, violations: [{ page, rule, detail }] }. */
export function auditDist(distDir) {
  const files = htmlFiles(distDir);
  const parsed = new Map(files.map((file) => {
    const html = readFileSync(file, 'utf8');
    const tags = parseTags(html);
    return [file, { html, tags, ids: new Set(tags.map((t) => t.attrs.id).filter(Boolean)) }];
  }));
  const violations = [];
  let links = 0;

  for (const [file, { html, tags, ids }] of parsed) {
    const page = relative(distDir, file).split(sep).join('/');
    const fail = (rule, detail) => violations.push({ page, rule, detail });
    const pageUrl = new URL(`http://dist.invalid/${page}`);
    const byName = (name) => tags.filter((t) => t.name === name);

    const htmlTag = byName('html')[0];
    if (!htmlTag?.attrs.lang?.trim()) fail('html-lang', '<html> needs a non-empty lang attribute');

    const titles = [...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1].trim());
    if (titles.length !== 1 || !titles[0]) fail('title', `expected one non-empty <title>, found ${JSON.stringify(titles)}`);

    const descriptions = byName('meta').filter((t) => t.attrs.name?.toLowerCase() === 'description');
    if (descriptions.length !== 1 || !descriptions[0].attrs.content?.trim()) {
      fail('meta-description', `expected one non-empty <meta name="description">, found ${descriptions.length}`);
    }

    const h1s = byName('h1').length;
    if (h1s !== 1) fail('single-h1', `expected exactly one <h1>, found ${h1s}`);

    const mains = byName('main');
    if (mains.length !== 1 || mains[0].attrs.id !== 'main') fail('main-landmark', 'expected exactly one <main id="main">');
    const anchors = byName('a');
    const skip = anchors.find((t) => (t.attrs.class ?? '').split(/\s+/).includes('skip'));
    if (!skip) fail('skip-link', 'missing <a class="skip"> skip link');
    else {
      if (skip.attrs.href !== '#main') fail('skip-link', `skip link targets ${skip.attrs.href}, expected #main`);
      if (anchors[0] !== skip) fail('skip-link', 'skip link must be the first link on the page');
    }

    for (const img of byName('img')) {
      if (!('alt' in img.attrs)) fail('img-alt', `<img src="${img.attrs.src ?? ''}"> has no alt attribute`);
    }

    for (const tag of tags) {
      if (tag.attrs.target?.toLowerCase() === '_blank') {
        const rel = (tag.attrs.rel ?? '').toLowerCase().split(/\s+/);
        if (!rel.includes('noopener')) fail('noopener', `<${tag.name} href="${tag.attrs.href ?? ''}" target="_blank"> lacks rel="noopener"`);
      }
      const attr = LINK_ATTRS[tag.name];
      const value = attr && tag.attrs[attr];
      if (value === undefined || !isInternal(value)) continue;
      if (tag.name === 'option' && !value.startsWith('/')) continue;
      if (tag.name === 'link' && !['icon', 'stylesheet', 'alternate', 'preload', 'modulepreload'].some((r) => (tag.attrs.rel ?? '').split(/\s+/).includes(r))) continue;
      links += 1;
      const url = new URL(value, pageUrl);
      const target = value.startsWith('#') ? file : resolveTarget(distDir, url.pathname);
      if (!target) { fail('broken-link', `<${tag.name} ${attr}="${value}"> does not resolve`); continue; }
      const fragment = decodeURIComponent(url.hash.slice(1));
      if (fragment && target.endsWith('.html') && !parsed.get(target)?.ids.has(fragment)) {
        fail('broken-link', `<${tag.name} ${attr}="${value}"> has no #${fragment} target`);
      }
    }
  }
  return { pages: files.length, links, violations };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const distDir = process.argv[2] ?? join(process.cwd(), 'dist');
  if (!existsSync(distDir)) { console.error(`check-dist: ${distDir} not found; run the build first.`); process.exit(1); }
  const { pages, links, violations } = auditDist(distDir);
  for (const v of violations) console.error(`${v.page}: [${v.rule}] ${v.detail}`);
  console.log(`check-dist: ${pages} pages, ${links} internal links, ${violations.length} violations.`);
  process.exit(violations.length ? 1 : 0);
}
