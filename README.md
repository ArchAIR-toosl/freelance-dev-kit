# Freelance Dev Kit: Claude Code skills for freelance developers

Three free Claude Code skills for the business side of freelance development: reporting to clients, winning work, and a service you can sell this week.

| Skill | What it does |
|---|---|
| [`/client-update`](skills/client-update/SKILL.md) | Turns your git history into a progress update a non-technical client reads in one minute, with an hours estimate. |
| [`/proposal`](skills/proposal/SKILL.md) | Job post and your real past work in, a 150-word proposal out. Flags bad-client warning signs. |
| [`/ai-visibility-check`](skills/ai-visibility-check/SKILL.md) | Checks whether AI search engines (ChatGPT search, Claude, Perplexity, Google AI answers) can reach and read a website: robots.txt rules for 16 AI crawlers, content without JavaScript, structured data, sitemap, llms.txt. |

Two of them come with zero-dependency Node scripts you can run without Claude.

![Freelance Dev Kit](assets/cover.png)

## Install

In Claude Code:

```
/plugin marketplace add ArchAIR-toosl/freelance-dev-kit
/plugin install freelance-dev-kit@freelance-dev-kit
```

Or without the plugin system: copy the folders inside `skills/` into `~/.claude/skills/` (or into your project's `.claude/skills/`).

Needs Node.js 18+ for the scripts, and git for `/client-update`.

## `/client-update`

You finish the week. The client wants to know what happened. Your commit log says `fix`, `wip`, `fix again`.

Run `/client-update` in the project and Claude will run a small script over `git log` (commits per day, areas touched, work sessions, hours estimate), read the diffs of any commit whose effect is unclear, and write the update in the client's language.

```
Subject: Shop update, 2-8 March

Hi Dana,

Done this week
- Customers can now log in with their email address, and the form
  tells them right away if the address is mistyped.

Next week
- Password reset by email.

Needs you
- The sender address you want reset emails to come from.

Time this period: about 2 hours.
```

The script on its own:

```
node skills/client-update/scripts/worklog.mjs --since "2026-03-01" --until "2026-03-31" --author "you@example.com"
```

Hours are estimated from commit timestamps: commits less than `--gap` minutes apart (default 120) form one work session, and each session gets `--lead` minutes (default 30) for the work before its first commit. It is an estimate, not a timesheet.

## `/ai-visibility-check`

Clients have started asking "why doesn't ChatGPT mention us?". Often the answer is boring: robots.txt copied from a blog post blocks the AI search crawler, or the page is empty until JavaScript runs.

```
/ai-visibility-check https://client-site.com
```

The script on its own prints JSON with a score, findings and who is let in:

```
node skills/ai-visibility-check/scripts/ai-visibility.mjs https://example.com --pages 3
```

```
score 91
pass ai-search-access     No search crawler is blocked at /.
pass content-without-js   OK on 1 page(s).
warn h1                   5 h1 elements
warn canonical            missing
warn sitemap              No sitemap found in robots.txt or at /sitemap.xml.
```

What it checks: HTTPS, robots.txt (parsed per RFC 9309: longest match, Allow wins ties, `*` and `$`), access for 16 AI crawlers split into search, training and on-demand fetchers, noindex and nosnippet, words present without JavaScript, title, description, h1, JSON-LD validity and types, canonical, language, sitemap, llms.txt.

What it does not do: it cannot tell you whether an AI system actually cites a site, and it does not promise that fixing the findings will make one do so. It reads public pages only, with pattern matching, not a browser.

## Check it on your machine

```
node test/worklog.test.mjs
node test/ai-visibility.test.mjs
```

## The paid kits

**[Freelance Dev Kit, $29](https://archair.gumroad.com/l/freelance-dev-kit)**: nine skills covering a client project from first message to recurring income. Adds `/estimate` (three-point hours from the codebase), `/scope` (statement of work with acceptance tests), `/change-request` (is "one more small thing" included?), `/invoice` (print-ready HTML, money in whole cents), `/handoff`, `/client-audit` (audit of a codebase a client brings you, with a priced fix plan) and `/retainer` (monthly care plan offer).

**[AI Visibility Audit Kit, $39](https://archair.gumroad.com/l/ai-visibility-kit)**: everything needed to sell AI visibility audits as a service. Adds `/ai-visibility-audit` (a verified multi-page audit rendered as a client-ready HTML report with a priced fix plan), `/ai-crawler-policy` (robots.txt rules that match what the owner actually wants), `/llms-txt`, `/schema-markup` (JSON-LD from what the page really says) and `/audit-offer` (tiers, listing text, buyer questions, delivery checklist).

## Notes

- The skills write drafts and reports from real data. You read them before a client does.
- Written with Claude Code and tested by running it. Bug reports and ideas: open an issue.
- MIT licence for everything in this repository.
