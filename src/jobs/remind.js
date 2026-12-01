import { config } from '../config.js';
import { dayKey } from '../time.js';
import { sync, currentStreak } from '../store.js';
import { sendMessage, esc } from '../telegram.js';

/**
 * Sends a nudge only if a daily goal is not met yet. Silent otherwise.
 * `final` = the late-evening reminder, with a firmer tone.
 */
export async function remind({ final = false } = {}) {
  const { history, warnings } = await sync(2);
  const today = history.days[dayKey()];
  const g = config.goals;

  const checks = [];
  if (config.leetcodeUser) checks.push({ field: 'leetcode', label: 'LeetCode', unit: 'solved', have: today.leetcode, goal: g.leetcode });
  if (config.githubUser) checks.push({ field: 'github', label: 'GitHub', unit: 'contributions', have: today.github, goal: g.github });

  const pending = checks.filter((c) => c.have < c.goal);
  if (!pending.length) {
    console.log('All goals met today — no reminder sent.');
    return;
  }

  const lines = [final ? '🚨 <b>Last call for today!</b>' : '⏰ <b>Daily check-in</b>', ''];
  for (const c of checks) {
    lines.push(`${c.have >= c.goal ? '✅' : '❌'} ${c.label}: ${c.have}/${c.goal} ${c.unit}`);
  }
  lines.push('');
  for (const c of pending) {
    const streak = currentStreak(history, c.field);
    lines.push(streak > 0
      ? `🔥 ${c.label} streak: <b>${streak} day${streak > 1 ? 's' : ''}</b> — don't break it!`
      : `💪 Start a new ${c.label} streak today.`);
  }
  if (pending.some((c) => c.field === 'leetcode')) {
    lines.push('', '👉 <a href="https://leetcode.com/problemset/">Open LeetCode</a>');
  }
  for (const w of warnings) lines.push(`\n⚠️ <i>${esc(w)}</i>`);

  await sendMessage(lines.join('\n'));
}
