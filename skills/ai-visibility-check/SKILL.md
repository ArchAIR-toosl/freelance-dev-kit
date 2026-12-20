---
name: ai-visibility-check
description: Check whether AI search engines and assistants (ChatGPT search, Claude, Perplexity, Google AI answers, Copilot) can reach and read a website. Reads robots.txt rules for 16 AI crawlers, llms.txt, the sitemap, and each page's text without JavaScript, metadata and structured data, then explains the result in plain language. Use when the user asks about AI visibility, GEO, AEO, "can ChatGPT see my site", AI crawlers, GPTBot or ClaudeBot access, llms.txt, or wants a quick AI-readiness check of a URL.
---

# AI visibility check

Answer one question for a site owner: can AI answer engines get in, and can they read what they find? This checks access and machine-readability. It cannot show whether an AI system actually cites the site, and nobody can promise that.

## 1. Run the check

Run the script next to this file (the path is relative to this skill's folder):

```
node scripts/ai-visibility.mjs https://example.com --pages 3
```

- `--pages N` checks the home page plus up to N-1 pages from the sitemap (1 to 50). Use 1 for a quick look, 3 to 5 for a small site.
- It fetches only public pages of the site the user named, a handful of requests in total.
- Only run it on a site the user owns, works for, or asked about. Do not point it at an address the user did not give you.

## 2. Read the result before you speak

The JSON has a `score`, `findings` (each `pass`, `warn` or `fail` with a `detail` and a `fix`), `agents` (who robots.txt lets in at `/`) and `pages`.

Check anything surprising yourself before reporting it:

- A `content-without-js` failure: fetch the page and look. A short page (a contact page) is not a rendering problem.
- A blocked crawler: read the site's robots.txt and quote the exact rule.
- The script uses pattern matching on HTML, not a browser. If a finding does not match what you see in the page source, trust the source and say so.

## 3. Explain it

Write for a site owner, not an SEO specialist. Lead with the answer.

```
AI visibility: <site>, <score>/100

Short answer: <one or two sentences: can AI search engines get in and read the site, and the one thing that matters most>

Must fix
- <finding in plain words>: <what it means for them>. Fix: <the fix>

Worth fixing
- <finding>: <fix>

Fine as it is
- <one line listing what passed>

AI crawlers
- Search (decides whether you can appear in AI answers): <allowed / blocked list>
- Training (your choice; blocking does not remove you from AI search): <allowed / blocked list>
- On-demand fetchers: <allowed / blocked list>
```

Rules:

- `fail` items go under "Must fix", `warn` under "Worth fixing". Order by weight.
- Blocking a **search** crawler (OAI-SearchBot, Claude-SearchBot, PerplexityBot, Googlebot, Bingbot) keeps the site out of that engine's answers. Say so plainly.
- Blocking a **training** crawler (GPTBot, ClaudeBot, Google-Extended and others) is a legitimate business choice. Report it as a fact, never as a fault.
- On-demand fetchers (ChatGPT-User, Claude-User, Perplexity-User) act for a person who asked for the page; operators say robots.txt may not apply to them. Report, do not grade.
- llms.txt is a proposed convention. No major AI provider has confirmed using it. Never present a missing llms.txt as the reason a site is not cited.
- Do not promise rankings, citations or traffic. Say what is blocked or unreadable today and what removing that obstacle makes possible.
- If the user owns the code for this site and it is in the current project, offer to make the fixes.
