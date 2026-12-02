import { local, lastDays, shiftKey, weekdayShort, fmtTime, fmtOffset, DAYS } from './time.js';
import { currentStreak, longestStreak } from './store.js';
import { esc } from './telegram.js';

function trackers(user) {
  const t = [];
  if (user.leetcode) t.push({ field: 'leetcode', label: 'LeetCode', unit: 'solved' });
  if (user.github) t.push({ field: 'github', label: 'GitHub', unit: 'contributions' });
  return t;
}

const warnLines = (warnings) => warnings.map((w) => `\n⚠️ <i>${esc(w)}</i>`);

/** Returns null if every goal is already met (= stay silent). */
export function reminderMessage(user, warnings, final) {
  const today = user.days[local(user.tz).key] ?? {};
  const ts = trackers(user);
  const pending = ts.filter((t) => (today[t.field] ?? 0) < user.goals[t.field]);
  if (!pending.length) return null;

  const lines = [final ? '🚨 <b>Last call for today!</b>' : '⏰ <b>Daily check-in</b>', ''];
  for (const t of ts) {
    const have = today[t.field] ?? 0;
    lines.push(`${have >= user.goals[t.field] ? '✅' : '❌'} ${t.label}: ${have}/${user.goals[t.field]} ${t.unit}`);
  }
  lines.push('');
  for (const t of pending) {
    const s = currentStreak(user, t.field);
    lines.push(s > 0 ? `🔥 ${t.label} streak: <b>${s} day${s > 1 ? 's' : ''}</b> — don't break it!` : `💪 Start a ${t.label} streak today.`);
  }
  if (pending.some((t) => t.field === 'leetcode')) lines.push('', '👉 <a href="https://leetcode.com/problemset/">Open LeetCode</a>');
  return [...lines, ...warnLines(warnings)].join('\n');
}

export function todayMessage(user, warnings) {
  const today = user.days[local(user.tz).key] ?? { problems: [] };
  const lines = ['📅 <b>Today</b>', ''];
  for (const t of trackers(user)) {
    const have = today[t.field] ?? 0;
    lines.push(`${have >= user.goals[t.field] ? '✅' : '⬜'} ${t.label}: ${have}/${user.goals[t.field]} ${t.unit}`);
  }
  for (const p of today.problems ?? []) {
    const dot = { Easy: '🟢', Medium: '🟡', Hard: '🔴' }[p.difficulty] ?? '⚪';
    lines.push(`   ${dot} ${esc(p.title)}`);
  }
  return [...lines, ...warnLines(warnings)].join('\n');
}

export function streakMessage(user, warnings) {
  const lines = ['🔥 <b>Streaks</b>', ''];
  for (const t of trackers(user)) {
    const c = currentStreak(user, t.field);
    lines.push(`${t.label}: <b>${c}</b> day${c === 1 ? "" : "s"} (best ${longestStreak(user, t.field)})`);
  }
  return [...lines, ...warnLines(warnings)].join('\n');
}

function summarize(user, keys) {
  const days = keys.map((k) => user.days[k]).filter(Boolean);
  const diff = { Easy: 0, Medium: 0, Hard: 0 };
  for (const d of days) for (const p of d.problems) if (p.difficulty in diff) diff[p.difficulty]++;
  return {
    any: days.length > 0,
    leetcode: days.reduce((a, d) => a + d.leetcode, 0),
    github: days.reduce((a, d) => a + d.github, 0),
    lcDays: days.filter((d) => d.leetcode >= user.goals.leetcode).length,
    ghDays: days.filter((d) => d.github >= user.goals.github).length,
    diff,
  };
}

function trend(now, before, hasPrev) {
  if (!hasPrev) return '';
  if (before === 0) return now > 0 ? '🆕' : '';
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? '(= last week)' : `(${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs last week)`;
}

export function weeklyMessage(user, warnings) {
  const end = local(user.tz).key;
  const week = lastDays(7, end);
  const s = summarize(user, week);
  const p = summarize(user, lastDays(7, shiftKey(end, -7)));

  const lines = [`📊 <b>Weekly report</b>  ${week[0]} → ${week[6]}`, ''];
  if (user.leetcode) {
    lines.push(`🧩 <b>LeetCode:</b> ${s.leetcode} solved ${trend(s.leetcode, p.leetcode, p.any)}`);
    lines.push(`   🟢 ${s.diff.Easy} Easy · 🟡 ${s.diff.Medium} Medium · 🔴 ${s.diff.Hard} Hard`);
    lines.push(`   Goal met ${s.lcDays}/7 days · 🔥 ${currentStreak(user, 'leetcode')} (best ${longestStreak(user, 'leetcode')})`, '');
  }
  if (user.github) {
    lines.push(`🐙 <b>GitHub:</b> ${s.github} contributions ${trend(s.github, p.github, p.any)}`);
    lines.push(`   Goal met ${s.ghDays}/7 days · 🔥 ${currentStreak(user, 'github')} (best ${longestStreak(user, 'github')})`, '');
  }

  const table = ['Day  LC  GH'];
  for (const k of week) {
    const d = user.days[k] ?? { leetcode: 0, github: 0 };
    table.push(`${weekdayShort(k)}  ${String(d.leetcode).padStart(2)}  ${String(d.github).padStart(2)}`);
  }
  lines.push(`<pre>${table.join('\n')}</pre>`);

  if (user.leetcode) {
    const zero = week.filter((k) => !(user.days[k]?.leetcode > 0)).map(weekdayShort);
    if (zero.length && zero.length < 7) lines.push(`💡 No LeetCode on: ${zero.join(', ')}`);
    if (s.leetcode >= 5 && s.diff.Medium + s.diff.Hard === 0) lines.push('💡 All Easy this week — try a Medium next week.');
  }
  return [...lines, ...warnLines(warnings)].join('\n');
}

export function settingsMessage(user) {
  const day = user.weekly ? DAYS[user.weekly.day][0].toUpperCase() + DAYS[user.weekly.day].slice(1) : null;
  return [
    '⚙️ <b>Your settings</b>',
    '',
    `LeetCode: ${user.leetcode ? `<code>${esc(user.leetcode)}</code>` : '— (/leetcode username)'}`,
    `GitHub: ${user.github ? `<code>${esc(user.github)}</code>` : '— (/github username)'}`,
    `Goals: ${user.goals.leetcode} LeetCode · ${user.goals.github} GitHub per day`,
    `Reminders: ${user.remind.length ? user.remind.map(fmtTime).join(', ') : 'off'}${user.paused ? ' (⏸ paused)' : ''}`,
    `Weekly report: ${user.weekly ? `${day} ${fmtTime(user.weekly.time)}` : 'off'}`,
    `Timezone: ${fmtOffset(user.tz)}`,
  ].join('\n');
}
