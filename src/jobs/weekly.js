import { config } from '../config.js';
import { dayKey, lastDays, shiftKey, weekdayShort } from '../time.js';
import { sync, currentStreak, longestStreak } from '../store.js';
import { sendMessage, esc } from '../telegram.js';

function summarize(history, keys) {
  const days = keys.map((k) => history.days[k]).filter(Boolean);
  const sum = (f) => days.reduce((a, d) => a + (d[f] ?? 0), 0);
  const diff = { Easy: 0, Medium: 0, Hard: 0 };
  for (const d of days) for (const p of d.problems ?? []) if (p.difficulty in diff) diff[p.difficulty]++;
  return {
    leetcode: sum('leetcode'),
    github: sum('github'),
    lcDays: days.filter((d) => d.leetcode >= config.goals.leetcode).length,
    ghDays: days.filter((d) => d.github >= config.goals.github).length,
    diff,
  };
}

function trend(now, before) {
  if (before === 0) return now > 0 ? '🆕' : '';
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? '(same as last week)' : `(${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs last week)`;
}

export async function weekly() {
  const { history, warnings } = await sync(7);
  const end = dayKey();
  const week = lastDays(7, end);
  const prevWeek = lastDays(7, shiftKey(end, -7));
  const s = summarize(history, week);
  const p = summarize(history, prevWeek);
  const hasPrev = prevWeek.some((k) => history.days[k]);

  const lines = [`📊 <b>Weekly report</b>  ${week[0]} → ${week[6]}`, ''];

  if (config.leetcodeUser) {
    lines.push(`🧩 <b>LeetCode:</b> ${s.leetcode} solved ${hasPrev ? trend(s.leetcode, p.leetcode) : ''}`);
    lines.push(`   🟢 ${s.diff.Easy} Easy · 🟡 ${s.diff.Medium} Medium · 🔴 ${s.diff.Hard} Hard`);
    lines.push(`   Active ${s.lcDays}/7 days · 🔥 streak ${currentStreak(history, 'leetcode')} (best ${longestStreak(history, 'leetcode')})`);
    lines.push('');
  }
  if (config.githubUser) {
    lines.push(`🐙 <b>GitHub:</b> ${s.github} contributions ${hasPrev ? trend(s.github, p.github) : ''}`);
    lines.push(`   Active ${s.ghDays}/7 days · 🔥 streak ${currentStreak(history, 'github')} (best ${longestStreak(history, 'github')})`);
    lines.push('');
  }

  // Day-by-day table
  const table = ['Day  LC  GH'];
  for (const k of week) {
    const d = history.days[k] ?? { leetcode: 0, github: 0 };
    table.push(`${weekdayShort(k)}  ${String(d.leetcode).padStart(2)}  ${String(d.github).padStart(2)}`);
  }
  lines.push(`<pre>${table.join('\n')}</pre>`);

  // One honest observation
  const zeroDays = week.filter((k) => (history.days[k]?.leetcode ?? 0) === 0).map(weekdayShort);
  if (config.leetcodeUser && zeroDays.length && zeroDays.length < 7) {
    lines.push(`💡 No LeetCode on: ${zeroDays.join(', ')}`);
  }
  if (config.leetcodeUser && s.leetcode >= 5 && s.diff.Medium + s.diff.Hard === 0) {
    lines.push('💡 All Easy this week — try one Medium next week.');
  }

  if (config.dashboardUrl) lines.push('', `📈 <a href="${esc(config.dashboardUrl)}">Open dashboard</a>`);
  for (const w of warnings) lines.push(`\n⚠️ <i>${esc(w)}</i>`);

  await sendMessage(lines.join('\n'));
}
