#!/usr/bin/env node
// Turns git history into a JSON work log: commits per day, areas touched,
// work sessions and an hours estimate. Zero dependencies; needs git and Node 18+.
//
//   node worklog.mjs [--repo .] [--since "7 days ago"] [--until now]
//                    [--author "name or email"] [--gap 120] [--lead 30]
//
// --gap   minutes of silence that end a work session (default 120)
// --lead  minutes added to each session for the work before its first commit (default 30)

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const RS = '\x1e'; // record separator between commits
const US = '\x1f'; // unit separator between fields

export function parseArgs(argv) {
  const opts = { repo: '.', since: '7 days ago', until: 'now', author: '', gap: 120, lead: 30 };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, '');
    const value = argv[i + 1];
    if (!(key in opts) || value === undefined) throw new Error(`Unknown or incomplete option: ${argv[i]}`);
    opts[key] = typeof opts[key] === 'number' ? Number(value) : value;
  }
  for (const key of ['gap', 'lead']) {
    if (!Number.isFinite(opts[key]) || opts[key] < 0) throw new Error(`--${key} must be a number of minutes`);
  }
  return opts;
}

export function readCommits({ repo, since, until, author }) {
  const args = [
    'log', '--no-merges', `--since=${since}`, `--until=${until}`,
    `--pretty=format:${RS}%H${US}%aI${US}%an${US}%s`, '--numstat',
  ];
  if (author) args.push(`--author=${author}`);
  // execFile, not a shell: option values can never run as commands.
  const out = execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return out.split(RS).filter((r) => r.trim()).map((record) => {
    const [head, ...statLines] = record.split('\n');
    const [hash, time, authorName, subject] = head.split(US);
    const files = statLines.filter((l) => l.trim()).map((l) => {
      const [added, deleted, path] = l.split('\t');
      // Binary files report "-" for both counts.
      return { path, added: Number(added) || 0, deleted: Number(deleted) || 0 };
    });
    return { hash, time, author: authorName, subject, files };
  });
}

const areaOf = (path) => (path.includes('/') ? path.split('/')[0] : '(root)');

export function summarize(commits, { gap = 120, lead = 30 } = {}) {
  const sorted = [...commits].sort((a, b) => new Date(a.time) - new Date(b.time));

  const days = new Map();
  const areas = new Map();
  for (const c of sorted) {
    const date = c.time.slice(0, 10); // the author's own local date
    const added = c.files.reduce((n, f) => n + f.added, 0);
    const deleted = c.files.reduce((n, f) => n + f.deleted, 0);
    if (!days.has(date)) days.set(date, []);
    days.get(date).push({
      hash: c.hash.slice(0, 7), time: c.time, author: c.author, subject: c.subject,
      files: c.files.length, added, deleted,
    });
    for (const area of new Set(c.files.map((f) => areaOf(f.path)))) {
      const a = areas.get(area) ?? { area, commits: 0, added: 0, deleted: 0 };
      a.commits += 1;
      for (const f of c.files) if (areaOf(f.path) === area) { a.added += f.added; a.deleted += f.deleted; }
      areas.set(area, a);
    }
  }

  // A session is a run of commits with no silence longer than `gap` minutes.
  const sessions = [];
  for (const c of sorted) {
    const t = new Date(c.time).getTime();
    const last = sessions.at(-1);
    if (last && t - last.endMs <= gap * 60_000) { last.endMs = t; last.commits += 1; }
    else sessions.push({ startMs: t, endMs: t, commits: 1 });
  }
  const outSessions = sessions.map((s) => ({
    start: new Date(s.startMs).toISOString(),
    end: new Date(s.endMs).toISOString(),
    minutes: Math.round((s.endMs - s.startMs) / 60_000) + lead,
    commits: s.commits,
  }));
  const minutes = outSessions.reduce((n, s) => n + s.minutes, 0);

  return {
    commits: sorted.length,
    authors: [...new Set(sorted.map((c) => c.author))],
    days: [...days].map(([date, list]) => ({ date, commits: list })),
    areas: [...areas.values()].sort((a, b) => b.commits - a.commits),
    sessions: outSessions,
    // An estimate from commit timestamps, rounded to quarter hours. Not a timesheet.
    estimatedHours: Math.round((minutes / 60) * 4) / 4,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const summary = summarize(readCommits(opts), opts);
    console.log(JSON.stringify({ range: { since: opts.since, until: opts.until }, ...summary }, null, 2));
  } catch (err) {
    console.error(`worklog: ${err.message.split('\n')[0]}`);
    process.exit(1);
  }
}
