# Freelance Dev Kit

Claude Code skills for the business side of freelance development work.

This repository holds the free part: **`/client-update`**, which turns your git history into a progress update a non-technical client can read in one minute, with an hours estimate.

![Freelance Dev Kit](assets/cover.png)

## What `/client-update` does

You finish the week. The client wants to know what happened. Your commit log says `fix`, `wip`, `fix again`.

Run `/client-update` in the project and Claude will:

1. Run a small script over `git log` to get commits per day, areas of the code touched, work sessions and an hours estimate.
2. Read the diffs of any commit whose effect is unclear.
3. Write the update in the client's language: what is done, what is in progress, what is next, what you need from them.

Example output:

```
Subject: Shop update, 2-8 March

Hi Dana,

Done this week
- Customers can now log in with their email address, and the form
  tells them right away if the address is mistyped.
- The setup instructions are written down, so anyone you hire later
  can run the shop on their own machine.

Next week
- Password reset by email.

Needs you
- The sender address you want reset emails to come from.

Time this period: about 2 hours.

Sam
```

Rules the skill follows: outcomes instead of activity, no file or function names, nothing reported as finished that the history does not show finished, delays stated plainly.

## Install

In Claude Code:

```
/plugin marketplace add ArchAIR-toosl/freelance-dev-kit
/plugin install client-update@freelance-dev-kit
```

Or without the plugin system: copy `plugins/client-update/skills/client-update` into `~/.claude/skills/` (or into your project's `.claude/skills/`).

Then, inside any git repository:

```
/client-update
/client-update for March, only my commits
```

Needs git, and Node.js 18+ for the script. Without Node the skill falls back to plain `git log`.

## The script on its own

`worklog.mjs` has no dependencies and prints JSON, so you can use it without Claude:

```
node plugins/client-update/skills/client-update/scripts/worklog.mjs --since "2026-03-01" --until "2026-03-31" --author "you@example.com"
```

```json
{
  "commits": 3,
  "authors": ["Dev"],
  "days": [{ "date": "2026-03-02", "commits": [{ "hash": "a1b2c3d", "subject": "Add login form", "files": 1, "added": 2, "deleted": 0 }] }],
  "areas": [{ "area": "src", "commits": 2, "added": 3, "deleted": 0 }],
  "sessions": [{ "minutes": 90, "commits": 2 }, { "minutes": 30, "commits": 1 }],
  "estimatedHours": 2
}
```

How hours are estimated: commits less than `--gap` minutes apart (default 120) belong to one work session, and each session gets `--lead` minutes (default 30) for the work before its first commit. It is an estimate from commit timestamps, not a timesheet. Work that never reached git is not counted.

Check it on your machine: `node test/worklog.test.mjs`

## The full kit

The paid kit has nine skills built the same way, covering a client project from first message to recurring income:

| Skill | What it does |
|---|---|
| `/proposal` | Job post and your real past work in, a 150-word proposal out. Flags bad-client warning signs. |
| `/estimate` | Reads the codebase, breaks work into tasks with low, likely and high hours, and does the arithmetic for a fixed price. |
| `/scope` | Brief or chat log to a statement of work: deliverables, acceptance tests, exclusions, milestones, payment schedule. |
| `/change-request` | Decides if "one more small thing" is included, a defect or a change, and writes the reply and the change order. |
| `/client-update` | This one. |
| `/invoice` | Print-ready HTML invoice from a milestone, items or git hours. Money arithmetic in whole cents. |
| `/handoff` | Writes HANDOFF.md from the repository, plus a delivery checklist. |
| `/client-audit` | Audits a codebase a client brings you and writes a client-facing report with a priced fix plan. |
| `/retainer` | Turns a finished project into a three-tier monthly care plan and the message that offers it. |

**[Get Freelance Dev Kit on Gumroad, $29](https://archair.gumroad.com/l/freelance-dev-kit)**

## Notes

- The skill writes a draft from your code. You read it and send it.
- Written with Claude Code and tested by running it. Bug reports and ideas: open an issue.
- MIT licence for everything in this repository.
