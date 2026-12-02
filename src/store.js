// Key-value storage (backed by data/db.json, see run.js). One key per user (`user:<chatId>`) plus an index of all user IDs.
import { local, dayRange, lastDays } from './time.js';
import * as leetcode from './sources/leetcode.js';
import * as github from './sources/github.js';

const KEEP_DAYS = 120;

export function newUser(chatId, name) {
  return {
    chatId,
    name,
    leetcode: null,
    github: null,
    goals: { leetcode: 1, github: 1 },
    remind: [17 * 60, 21 * 60], // minutes since local midnight
    weekly: { day: 0, time: 21 * 60 }, // Sunday 9 PM
    tz: 330, // IST
    paused: false,
    sent: {}, // task key -> date key it last ran
    days: {}, // date key -> { leetcode, problems: [{title, slug, difficulty}], github }
    createdAt: new Date().toISOString(),
  };
}

export async function getUser(env, chatId) {
  const raw = await env.DB.get(`user:${chatId}`);
  return raw ? JSON.parse(raw) : null;
}

export async function saveUser(env, user) {
  const keys = Object.keys(user.days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete user.days[k];
  await env.DB.put(`user:${user.chatId}`, JSON.stringify(user));
}

export async function listUserIds(env) {
  return JSON.parse((await env.DB.get('users')) ?? '[]');
}

export async function addUserId(env, chatId) {
  const ids = await listUserIds(env);
  if (!ids.includes(chatId)) {
    ids.push(chatId);
    await env.DB.put('users', JSON.stringify(ids));
  }
}

/**
 * Fetch fresh activity for the last `n` local days into user.days (does not save).
 * Returns warnings; a failing source never throws.
 */
export async function sync(env, user, n = 1) {
  const today = local(user.tz).key;
  const keys = lastDays(n, today);
  const warnings = [];
  for (const k of keys) user.days[k] ??= { leetcode: 0, problems: [], github: 0 };

  if (user.leetcode) {
    try {
      const known = {};
      for (const d of Object.values(user.days)) for (const p of d.problems) if (p.difficulty) known[p.slug] = p.difficulty;

      const subs = await leetcode.getRecentAccepted(user.leetcode);
      for (const s of subs) {
        const day = user.days[local(user.tz, s.at).key];
        if (!day || day.problems.some((p) => p.slug === s.slug)) continue;
        day.problems.push({ title: s.title, slug: s.slug, difficulty: known[s.slug] ?? null });
      }
      // Fill in difficulties (capped per run to stay polite to the API).
      let lookups = 0;
      for (const k of keys) {
        for (const p of user.days[k].problems) {
          if (p.difficulty || lookups >= 6) continue;
          p.difficulty = known[p.slug] ??= await leetcode.getDifficulty(p.slug).catch(() => null);
          lookups++;
        }
        user.days[k].leetcode = user.days[k].problems.length;
      }
    } catch (e) {
      warnings.push(`LeetCode: ${e.message}`);
    }
  }

  if (user.github) {
    try {
      for (const k of keys) {
        const { start, end } = dayRange(k, user.tz);
        user.days[k].github = await github.getContributions(user.github, env.GH_STATS_TOKEN, start, end);
      }
    } catch (e) {
      warnings.push(`GitHub: ${e.message}`);
    }
  }
  return warnings;
}

/** Rough number of outbound requests a sync of n days costs. */
export const syncCost = (user, n) => (user.leetcode ? 3 : 0) + (user.github ? n : 0);

const met = (user, day, field) => (day?.[field] ?? 0) >= user.goals[field];

/** Streak ending today; if today isn't done yet it still counts from yesterday. */
export function currentStreak(user, field) {
  let key = local(user.tz).key;
  let streak = 0;
  const today = key;
  for (;;) {
    const day = user.days[key];
    if (met(user, day, field)) streak++;
    else if (key !== today) break;
    key = new Date(Date.parse(`${key}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    if (!user.days[key] && key !== today) break;
  }
  return streak;
}

export function longestStreak(user, field) {
  let best = 0, run = 0, prev = null;
  for (const k of Object.keys(user.days).sort()) {
    const consecutive = prev && Date.parse(k) - Date.parse(prev) === 86_400_000;
    run = met(user, user.days[k], field) ? (consecutive ? run + 1 : 1) : 0;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}
