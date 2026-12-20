// Self-check against a local test server. Run: node test/ai-visibility.test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { parseRobots, isAllowed, analyzeHtml, audit } from '../skills/ai-visibility-check/scripts/ai-visibility.mjs';

// --- robots.txt rules ---
const robots = parseRobots(`
# comment
User-agent: *
Disallow: /private/
Allow: /private/press/
Disallow: /*.pdf$

User-agent: GPTBot
User-agent: CCBot
Disallow: /

User-agent: PerplexityBot
Disallow:

Sitemap: https://example.com/sitemap.xml
`);
assert.deepEqual(robots.sitemaps, ['https://example.com/sitemap.xml']);
assert.equal(isAllowed(robots, 'ClaudeBot', '/').allowed, true);
assert.equal(isAllowed(robots, 'ClaudeBot', '/private/x').allowed, false);
assert.equal(isAllowed(robots, 'ClaudeBot', '/private/press/a').allowed, true, 'longer Allow beats shorter Disallow');
assert.equal(isAllowed(robots, 'ClaudeBot', '/file.pdf').allowed, false, '$ anchors the end');
assert.equal(isAllowed(robots, 'ClaudeBot', '/file.pdf?x=1').allowed, true);
assert.equal(isAllowed(robots, 'GPTBot', '/').allowed, false);
assert.equal(isAllowed(robots, 'gptbot', '/').allowed, false, 'agent names are case-insensitive');
assert.equal(isAllowed(robots, 'CCBot', '/').allowed, false, 'consecutive user-agent lines share rules');
assert.equal(isAllowed(robots, 'PerplexityBot', '/private/x').allowed, true, 'own group replaces *, empty Disallow allows all');
assert.equal(isAllowed(parseRobots('User-agent: *\nDisallow: /a\nAllow: /a'), 'X', '/a').allowed, true, 'tie goes to Allow');
assert.equal(isAllowed(parseRobots(''), 'GPTBot', '/').allowed, true, 'no rules means allowed');

// --- page analysis ---
const good = `<!doctype html><html lang="en"><head><title>Acme Dental Clinic in Springfield</title>
<meta name="description" content="Family dental clinic in Springfield: check-ups, fillings and braces, open six days a week.">
<link rel="canonical" href="/"><meta property="og:title" content="Acme">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Dentist","name":"Acme"},{"@type":["WebSite"]}]}</script>
</head><body><h1>Acme Dental</h1><h2>What does a check-up cost?</h2><h2>Opening hours</h2>
<p>${'Plain readable words. '.repeat(100)}</p><script>var hidden = "not content";</script></body></html>`;
const g = analyzeHtml(good);
assert.equal(g.title, 'Acme Dental Clinic in Springfield');
assert.equal(g.lang, 'en');
assert.deepEqual(g.schemaTypes, ['Dentist', 'WebSite']);
assert.equal(g.h1.length, 1);
assert.equal(g.questionHeadings, 1);
assert.ok(g.words > 300 && g.words < 330, 'script text is not counted');
assert.equal(g.noindex, false);

const spa = analyzeHtml('<html><head><meta name="robots" content="NOINDEX, nofollow"><script type="application/ld+json">{broken</script></head><body><div id="root"></div><script>render()</script></body></html>');
assert.equal(spa.words, 0);
assert.equal(spa.noindex, true);
assert.equal(spa.invalidJsonLd, 1);
assert.equal(analyzeHtml('<html></html>', { 'x-robots-tag': 'nosnippet' }).nosnippet, true);

// --- full audit against a local site ---
const sites = {
  good: {
    '/': good,
    '/robots.txt': 'User-agent: *\nAllow: /\nUser-agent: GPTBot\nDisallow: /\nSitemap: http://HOST/sitemap.xml\n',
    '/sitemap.xml': '<urlset><url><loc>http://HOST/</loc></url><url><loc>http://HOST/about</loc></url></urlset>',
    '/about': good,
    '/llms.txt': '# Acme Dental\n\n- [Home](http://HOST/)\n',
  },
  bad: {
    '/': '<html><head><title>x</title><meta name="robots" content="noindex"></head><body><div id="app"></div></body></html>',
    '/robots.txt': 'User-agent: PerplexityBot\nDisallow: /\n',
  },
};
let current = 'good';
const server = createServer((req, res) => {
  const body = sites[current][req.url];
  if (body === undefined) { res.writeHead(404, { 'content-type': 'text/html' }); res.end('<html><body>not found</body></html>'); return; }
  res.writeHead(200, { 'content-type': req.url.endsWith('.txt') ? 'text/plain' : req.url.endsWith('.xml') ? 'application/xml' : 'text/html' });
  res.end(body.replaceAll('HOST', req.headers.host));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const level = (report, id) => report.findings.find((f) => f.id === id).level;

try {
  const a = await audit(base, { pages: 5 });
  assert.equal(a.pages.length, 2, 'home plus the one other sitemap URL');
  assert.equal(a.sitemapUrls, 2);
  assert.equal(level(a, 'ai-search-access'), 'pass', 'blocking a training crawler is not a failure');
  assert.equal(a.agents.find((x) => x.ua === 'GPTBot').allowed, false);
  assert.equal(a.agents.find((x) => x.ua === 'OAI-SearchBot').allowed, true);
  for (const id of ['indexable', 'content-without-js', 'title', 'description', 'h1', 'structured-data', 'canonical', 'lang', 'sitemap', 'llms-txt']) {
    assert.equal(level(a, id), 'pass', id);
  }
  assert.equal(level(a, 'https'), 'fail', 'the test server is plain http');
  assert.equal(a.score, 96); // 78 of 81 points: only the 3-point HTTPS check fails
  assert.ok(a.findings.filter((f) => f.level === 'pass').every((f) => f.fix === null));

  current = 'bad';
  const b = await audit(base);
  assert.equal(level(b, 'ai-search-access'), 'fail');
  assert.match(b.findings.find((f) => f.id === 'ai-search-access').detail, /PerplexityBot/);
  assert.equal(level(b, 'indexable'), 'fail');
  assert.equal(level(b, 'content-without-js'), 'fail');
  assert.equal(level(b, 'structured-data'), 'warn');
  assert.equal(level(b, 'sitemap'), 'warn');
  assert.equal(level(b, 'llms-txt'), 'warn', 'an HTML 404 page is not an llms.txt');
  assert.ok(b.score < 30);

  const down = await audit('http://127.0.0.1:1');
  assert.equal(down.score, 0);
  assert.equal(down.findings[0].id, 'reachable');
  await assert.rejects(audit('ftp://example.com'), /http/);
  console.log('ai-visibility: all checks passed');
} finally {
  server.close();
}
