---
name: client-update
description: Turn this repository's git history into a plain-English progress update a non-technical client can read in one minute, with an hours estimate. Use when the user asks for a client update, weekly report, status email, progress summary, "what did I do this week", or a work log for a client or manager.
---

# Client update

Write the update a freelancer sends a client: what got done, what it means for them, what is next, what you need from them. The client does not read code.

## 1. Collect the facts

Run the work log script that sits next to this file:

```
node scripts/worklog.mjs --since "7 days ago"
```

- The path is relative to this skill's folder. Run it from the client's repository with `--repo <path>` or from inside the repository.
- Use the period the user named (`--since "2026-03-01" --until "2026-03-31"`). Default: the last 7 days.
- In a shared repository add `--author "<the user's git name or email>"`.
- No Node? Use `git log --no-merges --since="7 days ago" --date=iso --numstat` and group it yourself.

If there are zero commits, say so and ask whether the period or the author filter is wrong. Do not invent work.

## 2. Understand the work

Commit subjects are notes to self. For any commit whose effect on the product is unclear, read its diff (`git show --stat <hash>`, then the files that matter) before describing it. Group commits by outcome for the client, not by day or by file.

## 3. Write the update

Use this shape. Keep it under 200 words unless the user asks for more.

```
Subject: <Project> update, <date range>

Hi <name>,

Done this week
- <outcome in the client's words, what they can now do or see>
- <outcome>

In progress
- <item>, expected <when>

Next week
- <item>

Needs you
- <a decision, an asset, or access you are waiting on; leave the section out if none>

Time this period: about <N> hours.

<sign-off>
```

Rules:

- Outcomes, not activity. "Customers can now reset their own password" beats "Implemented reset token flow".
- No file names, function names, library names or commit hashes unless the client is technical.
- Bug fixes: say what the customer saw and that it is fixed. Do not make a bug sound worse than it was.
- Never claim something is finished that the history does not show finished. Unmerged or half-done work goes under "In progress".
- Risks and delays go in the update, stated plainly with the new date. Do not bury them.
- The hours figure is `estimatedHours` from the script: an estimate from commit timestamps. Say "about". If the user tracks time elsewhere, use their number instead.
- Match the language and tone of earlier messages to this client if the user shares them.

## 4. Hand over

Show the update ready to paste. Under it, in one or two lines, tell the user what you were unsure about (a commit you could not interpret, hours that look too low because work happened outside git).
