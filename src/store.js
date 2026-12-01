// Daily history lives in data/history.json and is committed back to the repo by
// the workflow. Every run re-syncs the last few days, so a delayed or skipped
// cron run never leaves a gap.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { config } from './config.js';
import { dayKey, dayRange, lastDays } from './time.js';
import * as leetcode from './sources/leetcode.js';
import * as github from './sources/github.js';

export async function loadHistory() {
  try {
    return JSON.parse(await readFile(config.historyPath, 'utf8'));
  } catch {
    return { days: {} };
  }
}

export async function saveHistory(history) {
  await mkdir(dirname(config.historyPath), { recursive: true });
  const sorted = Object.fromEntries(Object.entries(history.days).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(config.historyPath, JSON.stringify({ days: sorted }, null, 2) + '\n');
}

const emptyDay = () => ({ leetcode: 0, problems: [], github: 0, commits: 0 });

/**
 * Pull fresh data for the last `n` days and merge it into history.
 * Returns { history, warnings } — a failing source becomes a warning, not a crash.
 */
export async function sync(n) {
  const history = await loadHistory();
  const keys = lastDays(n);
  const warnings = [];
  for (const k of keys) history.days[k] ??= emptyDay();

  // Difficulty cache from what we already know.
  const known = {};
  for (const d of Object.values(history.days)) for (const p of d.problems ?? []) known[p.slug] = p.difficulty;

  if (config.leetcodeUser) {
    try {
      const subs = await leetcode.getRecentAccepted(config.leetcodeUser);
      for (const s of subs) {
        const day = history.days[dayKey(s.at)];
        if (!day || day.problems.some((p) => p.slug === s.slug)) continue; // outside window or duplicate
        known[s.slug] ??= await leetcode.getDifficulty(s.slug).catch(() => 'Unknown');
        day.problems.push({ title: s.title, slug: s.slug, difficulty: known[s.slug] });
      }
      // Union with existing data: older solves may have dropped off the 20-item list.
      for (const k of keys) history.days[k].leetcode = history.days[k].problems.length;
    } catch (e) {
      warnings.push(`LeetCode fetch failed (${e.message}) — showing last saved data`);
    }
  }

  if (config.githubUser) {
    try {
      for (const k of keys) {
        const { start, end } = dayRange(k);
        const c = await github.getContributions(config.githubUser, config.githubToken, start, end);
        history.days[k].github = c.total;
        history.days[k].commits = c.commits;
      }
    } catch (e) {
      warnings.push(`GitHub fetch failed (${e.message}) — showing last saved data`);
    }
  }

  await saveHistory(history);
  return { history, warnings };
}

const met = (day, field) => (day?.[field] ?? 0) >= config.goals[field];

/** Current streak for a field. If today's goal isn't met yet, the streak is still alive from yesterday. */
export function currentStreak(history, field, today = dayKey()) {
  const keys = Object.keys(history.days).filter((k) => k <= today).sort().reverse();
  let streak = 0;
  let expected = today;
  for (const k of keys) {
    if (k !== expected) break;
    if (met(history.days[k], field)) streak++;
    else if (k !== today) break;
    expected = new Date(Date.parse(`${k}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  }
  return streak;
}

export function longestStreak(history, field) {
  const keys = Object.keys(history.days).sort();
  let best = 0, run = 0, prev = null;
  for (const k of keys) {
    const consecutive = prev && Date.parse(k) - Date.parse(prev) === 86_400_000;
    run = met(history.days[k], field) ? (consecutive ? run + 1 : 1) : 0;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}
