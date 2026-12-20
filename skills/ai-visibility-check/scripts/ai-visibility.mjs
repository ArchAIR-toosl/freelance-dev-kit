#!/usr/bin/env node
// Checks whether AI search engines and assistants can reach and read a website.
// Zero dependencies; Node 18+.
//
//   node ai-visibility.mjs https://example.com [--pages 5]
//
// Prints JSON: a score, which AI crawlers robots.txt lets in, and per-page findings.
// It reads only public pages of the site you name. It cannot tell you whether an
// AI system actually cites the site: it checks access and machine-readability.

import { pathToFileURL } from 'node:url';

// Crawler names as published by their operators, checked 2026-12. Edit freely.
// kind: search = builds the index an AI answer engine cites from;
//       training = collects model training data; user = fetches a page a person asked for.
export const AI_AGENTS = [
  { ua: 'OAI-SearchBot', owner: 'OpenAI', kind: 'search' },
  { ua: 'Claude-SearchBot', owner: 'Anthropic', kind: 'search' },
  { ua: 'PerplexityBot', owner: 'Perplexity', kind: 'search' },
  { ua: 'Googlebot', owner: 'Google', kind: 'search' },
  { ua: 'Bingbot', owner: 'Microsoft', kind: 'search' },
  { ua: 'GPTBot', owner: 'OpenAI', kind: 'training' },
  { ua: 'ClaudeBot', owner: 'Anthropic', kind: 'training' },
  { ua: 'Google-Extended', owner: 'Google', kind: 'training' },
  { ua: 'Applebot-Extended', owner: 'Apple', kind: 'training' },
  { ua: 'meta-externalagent', owner: 'Meta', kind: 'training' },
  { ua: 'CCBot', owner: 'Common Crawl', kind: 'training' },
  { ua: 'Bytespider', owner: 'ByteDance', kind: 'training' },
  { ua: 'Amazonbot', owner: 'Amazon', kind: 'training' },
  { ua: 'ChatGPT-User', owner: 'OpenAI', kind: 'user' },
  { ua: 'Claude-User', owner: 'Anthropic', kind: 'user' },
  { ua: 'Perplexity-User', owner: 'Perplexity', kind: 'user' },
];

// ---------- robots.txt (RFC 9309) ----------

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const colon = line.indexOf(':');
    if (colon < 1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      // Consecutive user-agent lines share one group; one after a rule starts a new group.
      if (!lastWasAgent) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      if (current && value) current.rules.push({ allow: key === 'allow', pattern: value });
      lastWasAgent = false;
    } else if (key === 'sitemap') {
      if (value) sitemaps.push(value);
    } else {
      lastWasAgent = false;
    }
  }
  return { groups, sitemaps };
}

function patternToRegExp(pattern) {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}

// Is `agent` allowed to fetch `path`? Longest matching rule wins; on a tie, allow wins.
export function isAllowed(robots, agent, path = '/') {
  const name = agent.toLowerCase();
  let groups = robots.groups.filter((g) => g.agents.includes(name));
  if (!groups.length) groups = robots.groups.filter((g) => g.agents.includes('*'));
  let best = null;
  for (const rule of groups.flatMap((g) => g.rules)) {
    if (!patternToRegExp(rule.pattern).test(path)) continue;
    if (!best || rule.pattern.length > best.pattern.length
      || (rule.pattern.length === best.pattern.length && rule.allow)) best = rule;
  }
  return { allowed: best ? best.allow : true, rule: best ? `${best.allow ? 'Allow' : 'Disallow'}: ${best.pattern}` : null };
}

// ---------- page analysis (regex heuristics, not a full HTML parser) ----------

const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
const stripTags = (s) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-\w:.]*)\s*=\s*("([^"]*)"|'([^']*)'|[^\s>]+)/g)) {
    out[m[1].toLowerCase()] = decode(m[3] ?? m[4] ?? m[2]);
  }
  return out;
}

function ldTypes(node, out) {
  if (Array.isArray(node)) { node.forEach((n) => ldTypes(n, out)); return; }
  if (!node || typeof node !== 'object') return;
  for (const t of [].concat(node['@type'] ?? [])) out.add(String(t));
  if (node['@graph']) ldTypes(node['@graph'], out);
}

export function analyzeHtml(html, headers = {}) {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const meta = (key) => metas.find((m) => (m.name ?? m.property ?? '').toLowerCase() === key)?.content ?? null;
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const headings = (level) => [...html.matchAll(new RegExp(`<h${level}\\b[^>]*>([\\s\\S]*?)</h${level}>`, 'gi'))]
    .map((m) => stripTags(m[1])).filter(Boolean);

  const types = new Set();
  let invalidJsonLd = 0;
  let jsonLdBlocks = 0;
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    jsonLdBlocks += 1;
    try { ldTypes(JSON.parse(m[1]), types); } catch { invalidJsonLd += 1; }
  }

  // What a crawler that does not run JavaScript can read.
  const text = stripTags(html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' '));
  const robotsMeta = [meta('robots'), meta('googlebot'), headers['x-robots-tag']].filter(Boolean).join(',').toLowerCase();
  const h2 = headings(2);
  const h3 = headings(3);

  return {
    title: stripTags(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') || null,
    description: meta('description'),
    canonical: links.find((l) => (l.rel ?? '').toLowerCase().split(/\s+/).includes('canonical'))?.href ?? null,
    lang: attrs(html.match(/<html\b[^>]*>/i)?.[0] ?? '').lang ?? null,
    h1: headings(1),
    h2Count: h2.length,
    questionHeadings: [...h2, ...h3].filter((h) => h.endsWith('?')).length,
    words: text ? text.split(' ').length : 0,
    jsonLdBlocks,
    invalidJsonLd,
    schemaTypes: [...types].sort(),
    noindex: /\bnoindex\b/.test(robotsMeta),
    nosnippet: /\bnosnippet\b|max-snippet\s*:\s*0\b/.test(robotsMeta),
    hasDate: Boolean(meta('article:published_time') || meta('article:modified_time') || /"date(Published|Modified)"\s*:/.test(html)),
    hasAuthor: Boolean(meta('author') || /"author"\s*:/.test(html)),
    openGraph: Boolean(meta('og:title')),
  };
}

// ---------- fetching ----------

export async function get(url, { timeoutMs = 15000, maxBytes = 3_000_000 } = {}) {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'ai-visibility-check/1.0', accept: 'text/html,text/plain,application/xml;q=0.9,*/*;q=0.8' },
    });
    // Read with a size cap so one huge file cannot exhaust memory.
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body ?? []) {
      size += chunk.length;
      chunks.push(chunk);
      if (size > maxBytes) break;
    }
    return {
      ok: res.ok, status: res.status, url: res.url, ms: Date.now() - started,
      headers: Object.fromEntries(res.headers), text: Buffer.concat(chunks).toString('utf8'),
    };
  } catch (err) {
    return { ok: false, status: 0, url, ms: Date.now() - started, headers: {}, text: '', error: err.cause?.code ?? err.name };
  }
}

const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decode(m[1]));

async function readSitemap(origin, declared) {
  for (const url of [...declared, `${origin}/sitemap.xml`]) {
    let res = await get(url);
    if (!res.ok) continue;
    if (/<sitemapindex/i.test(res.text)) {
      const child = locs(res.text)[0];
      if (!child) continue;
      res = await get(child);
      if (!res.ok) continue;
    }
    const urls = locs(res.text);
    if (urls.length) return { url, urls };
  }
  return null;
}

// ---------- the audit ----------

const worst = (levels) => ['fail', 'warn', 'pass'].find((l) => levels.includes(l)) ?? 'pass';

export async function audit(input, { pages: maxPages = 1 } = {}) {
  // A bare domain gets https://; any other scheme is kept so it can be refused below.
  const start = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `https://${input}`);
  if (!['http:', 'https:'].includes(start.protocol)) throw new Error('only http and https URLs are supported');
  const home = await get(start.href);
  if (!home.ok) {
    return {
      site: start.origin, score: 0, pages: [], agents: [],
      findings: [{ id: 'reachable', level: 'fail', weight: 10, title: 'The site did not answer',
        detail: `GET ${start.href} returned ${home.status || home.error}.`, fix: 'Check the address, DNS and hosting. Nothing else can be checked until the home page loads.' }],
    };
  }
  const origin = new URL(home.url).origin;

  const robotsRes = await get(`${origin}/robots.txt`);
  const robotsIsText = robotsRes.ok && !/<html/i.test(robotsRes.text.slice(0, 500));
  const robots = parseRobots(robotsIsText ? robotsRes.text : '');
  const agents = AI_AGENTS.map((a) => ({ ...a, ...isAllowed(robots, a.ua, '/') }));

  const sitemap = await readSitemap(origin, robots.sitemaps);
  const llms = await get(`${origin}/llms.txt`);
  const hasLlms = llms.ok && /^\s*#\s+\S/.test(llms.text) && !/<html/i.test(llms.text.slice(0, 500));

  const targets = [home.url, ...(sitemap?.urls ?? []).filter((u) => u.startsWith(origin) && u !== home.url)]
    .slice(0, Math.max(1, maxPages));
  const pages = [];
  for (const url of targets) {
    const res = url === home.url ? home : await get(url);
    pages.push({ url, status: res.status, ms: res.ms, ...(res.ok ? analyzeHtml(res.text, res.headers) : { error: res.error ?? `HTTP ${res.status}` }) });
  }
  const read = pages.filter((p) => !p.error);

  // Each check grades every page; the finding takes the worst grade and names the pages.
  const perPage = (id, weight, title, grade, fix) => {
    const graded = read.map((p) => ({ url: p.url, ...grade(p) }));
    const level = worst(graded.map((g) => g.level));
    const bad = graded.filter((g) => g.level === level && level !== 'pass');
    return { id, level, weight, title, fix: level === 'pass' ? null : fix,
      detail: level === 'pass' ? `OK on ${graded.length} page(s).` : bad.map((g) => `${g.url}: ${g.note}`).join(' | ') };
  };
  const within = (value, min, max) => value && value.length >= min && value.length <= max;

  const blockedSearch = agents.filter((a) => a.kind === 'search' && !a.allowed);
  const findings = [
    { id: 'https', weight: 3, level: origin.startsWith('https:') ? 'pass' : 'fail', title: 'Served over HTTPS',
      detail: origin, fix: 'Serve the site over HTTPS and redirect HTTP to it.' },
    { id: 'robots-file', weight: 2, level: robotsIsText ? 'pass' : (robotsRes.status >= 500 || robotsRes.status === 0 ? 'fail' : 'warn'), title: 'robots.txt is readable',
      detail: robotsIsText ? `${origin}/robots.txt` : `robots.txt returned ${robotsRes.status || robotsRes.error}${robotsRes.ok ? ' but looks like an HTML page' : ''}.`,
      fix: robotsRes.status >= 500 || robotsRes.status === 0
        ? 'A robots.txt that errors makes crawlers assume the whole site is off limits. Make it return 200 with plain text, or 404.'
        : 'Add a plain-text robots.txt. Without one everything is allowed, but you cannot state a policy or point to the sitemap.' },
    { id: 'ai-search-access', weight: 15, level: blockedSearch.length ? 'fail' : 'pass', title: 'AI search crawlers may read the site',
      detail: blockedSearch.length ? `Blocked: ${blockedSearch.map((a) => `${a.ua} (${a.rule})`).join(', ')}` : 'No search crawler is blocked at /.',
      fix: 'A blocked search crawler cannot list the site in that engine\'s answers. Remove the Disallow for these agents unless the block is intended.' },
    perPage('indexable', 10, 'Pages allow indexing and snippets', (p) => (
      p.noindex ? { level: 'fail', note: 'noindex' } : p.nosnippet ? { level: 'warn', note: 'nosnippet or max-snippet:0' } : { level: 'pass' }),
    'noindex removes the page from search indexes; nosnippet stops engines quoting it. Remove them from pages you want cited.'),
    perPage('content-without-js', 15, 'Content is in the HTML, without JavaScript', (p) => (
      p.words < 50 ? { level: 'fail', note: `${p.words} words` } : p.words < 200 ? { level: 'warn', note: `${p.words} words` } : { level: 'pass' }),
    'Most AI crawlers do not run JavaScript, so they see only this text. Render the main content on the server or pre-render it.'),
    perPage('title', 5, 'Page title', (p) => (within(p.title, 10, 70) ? { level: 'pass' } : { level: p.title ? 'warn' : 'fail', note: p.title ? `${p.title.length} characters` : 'missing' }),
      'Give every page its own title of 10 to 70 characters that says what the page is.'),
    perPage('description', 5, 'Meta description', (p) => (within(p.description, 50, 170) ? { level: 'pass' } : { level: 'warn', note: p.description ? `${p.description.length} characters` : 'missing' }),
      'Add a meta description of 50 to 170 characters that states the page\'s main fact or offer.'),
    perPage('h1', 4, 'One main heading', (p) => (p.h1.length === 1 ? { level: 'pass' } : { level: 'warn', note: `${p.h1.length} h1 elements` }),
      'Use exactly one h1 per page, naming the page\'s subject.'),
    perPage('structured-data', 10, 'Structured data (JSON-LD)', (p) => (
      p.invalidJsonLd ? { level: 'fail', note: `${p.invalidJsonLd} block(s) are not valid JSON` }
        : p.jsonLdBlocks ? { level: 'pass' } : { level: 'warn', note: 'none' }),
    'Add valid schema.org JSON-LD that matches what is on the page (Organization, LocalBusiness, Product, Article, FAQPage). Describe only what the page really shows.'),
    perPage('canonical', 3, 'Canonical URL', (p) => (p.canonical ? { level: 'pass' } : { level: 'warn', note: 'missing' }),
      'Add <link rel="canonical"> so duplicate URLs are understood as one page.'),
    perPage('lang', 2, 'Language declared', (p) => (p.lang ? { level: 'pass' } : { level: 'warn', note: 'missing' }),
      'Set the lang attribute on <html>.'),
    { id: 'sitemap', weight: 5, level: sitemap ? 'pass' : 'warn', title: 'XML sitemap',
      detail: sitemap ? `${sitemap.url} lists ${sitemap.urls.length} URL(s).` : 'No sitemap found in robots.txt or at /sitemap.xml.',
      fix: 'Publish an XML sitemap and name it in robots.txt with a Sitemap: line.' },
    { id: 'llms-txt', weight: 2, level: hasLlms ? 'pass' : 'warn', title: 'llms.txt',
      detail: hasLlms ? `${origin}/llms.txt` : 'Not found.',
      fix: 'Optional. llms.txt is a proposed convention; no major AI provider has confirmed that it uses the file. It is cheap to add and does no harm.' },
  ].map((f) => (f.level === 'pass' ? { ...f, fix: null } : f));

  const earned = findings.reduce((n, f) => n + f.weight * ({ pass: 1, warn: 0.5, fail: 0 }[f.level]), 0);
  const total = findings.reduce((n, f) => n + f.weight, 0);
  return {
    site: origin,
    checkedAt: new Date().toISOString(),
    score: Math.round((earned / total) * 100),
    findings,
    agents,
    sitemapUrls: sitemap?.urls.length ?? 0,
    pages,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [url, flag, n] = process.argv.slice(2);
  const pages = flag === '--pages' ? Number(n) : 1;
  if (!url || (flag && flag !== '--pages') || !Number.isInteger(pages) || pages < 1 || pages > 50) {
    console.error('usage: node ai-visibility.mjs https://example.com [--pages 1-50]');
    process.exit(1);
  }
  audit(url, { pages }).then((r) => console.log(JSON.stringify(r, null, 2)), (err) => { console.error(`ai-visibility: ${err.message}`); process.exit(1); });
}
