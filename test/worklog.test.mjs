// Self-check: builds a throwaway repo with known commit times and checks the summary.
// Run: node test/worklog.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs, readCommits, summarize } from '../plugins/client-update/skills/client-update/scripts/worklog.mjs';

const repo = mkdtempSync(join(tmpdir(), 'worklog-'));
const git = (args, date) => execFileSync('git', ['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', ...args], {
  cwd: repo, encoding: 'utf8',
  env: { ...process.env, ...(date && { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }) },
});
const commit = (file, text, message, date) => {
  mkdirSync(join(repo, file, '..'), { recursive: true });
  writeFileSync(join(repo, file), text);
  git(['add', '-A']);
  git(['commit', '-q', '-m', message], date);
};

try {
  git(['init', '-q']);
  commit('src/login.js', 'a\nb\n', 'Add login form', '2026-03-02T10:00:00+00:00');
  commit('src/login.js', 'a\nb\nc\n', 'Validate email', '2026-03-02T11:00:00+00:00');
  commit('README.md', 'docs\n', 'Document setup; rm -rf $(x)', '2026-03-02T16:00:00+00:00');

  const opts = parseArgs(['--repo', repo, '--since', '2026-03-01', '--until', '2026-03-03']);
  const s = summarize(readCommits(opts), opts);

  assert.equal(s.commits, 3);
  assert.equal(s.days.length, 1);
  assert.equal(s.days[0].date, '2026-03-02');
  assert.deepEqual(s.days[0].commits.map((c) => c.subject), ['Add login form', 'Validate email', 'Document setup; rm -rf $(x)']);
  // 10:00-11:00 is one session (60 + 30 lead), 16:00 is another (0 + 30 lead): 2 hours.
  assert.deepEqual(s.sessions.map((x) => x.minutes), [90, 30]);
  assert.equal(s.estimatedHours, 2);
  assert.deepEqual(s.areas.find((a) => a.area === 'src'), { area: 'src', commits: 2, added: 3, deleted: 0 });
  assert.equal(s.areas.find((a) => a.area === '(root)').commits, 1);

  // An author filter that matches nobody gives an empty, valid summary.
  const none = summarize(readCommits({ ...opts, author: 'nobody; echo hacked' }), opts);
  assert.equal(none.commits, 0);
  assert.equal(none.estimatedHours, 0);

  assert.throws(() => parseArgs(['--gap', 'abc']), /--gap/);
  assert.throws(() => parseArgs(['--nope', '1']), /Unknown/);
  console.log('worklog: all checks passed');
} finally {
  rmSync(repo, { recursive: true, force: true });
}
