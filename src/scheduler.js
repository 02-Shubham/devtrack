// Runs on every GitHub Actions tick (every 15 min). For each user, works out what's due
// in *their* timezone: reminders, the weekly report, and a nightly data save.
import { listUserIds, getUser, saveUser, sync, syncCost } from './store.js';
import { local } from './time.js';
import { send } from './telegram.js';
import { reminderMessage, weeklyMessage } from './reports.js';

const WINDOW = 90;       // a task can still fire up to 90 min late (GitHub runs can be delayed/skipped)
const SNAPSHOT = 23 * 60 + 15; // save the day's data at ~11:15 PM local
const BUDGET = 200;      // max outbound API requests per run

export async function runScheduler(env, now = new Date()) {
  const ids = await listUserIds(env);
  const budget = { left: BUDGET };
  for (const id of ids) {
    if (budget.left < 5) break; // the rest will be picked up in the next run (5 min later)
    const user = await getUser(env, id);
    if (!user || user.paused || (!user.leetcode && !user.github)) continue;
    try {
      await processUser(env, user, now, budget);
    } catch (e) {
      console.error(`user ${id}:`, e);
    }
  }
}

export function dueTasks(user, now) {
  const L = local(user.tz, now);
  const due = (key, min) => L.minutes >= min && L.minutes < min + WINDOW && user.sent[key] !== L.key;
  const tasks = [];
  user.remind.forEach((m, i) => {
    if (due(`r:${m}`, m)) tasks.push({ key: `r:${m}`, type: 'remind', final: user.remind.length > 1 && i === user.remind.length - 1 });
  });
  if (user.weekly && L.weekday === user.weekly.day && due('weekly', user.weekly.time)) tasks.push({ key: 'weekly', type: 'weekly' });
  if (due('snap', SNAPSHOT)) tasks.push({ key: 'snap', type: 'snapshot' });
  return { tasks, today: L.key };
}

async function processUser(env, user, now, budget) {
  const { tasks, today } = dueTasks(user, now);
  if (!tasks.length) return;

  const days = tasks.some((t) => t.type !== 'remind') ? 2 : 1;
  const cost = syncCost(user, days) + tasks.length;
  if (cost > budget.left) return; // try next run
  budget.left -= cost;

  const warnings = await sync(env, user, days);
  // Only send one reminder even if two became due at once (e.g. after an outage).
  const reminders = tasks.filter((t) => t.type === 'remind');
  const remind = reminders.at(-1);

  try {
    if (remind) {
      const msg = reminderMessage(user, warnings, remind.final);
      if (msg) await send(env, user.chatId, msg);
    }
    if (tasks.some((t) => t.type === 'weekly')) await send(env, user.chatId, weeklyMessage(user, warnings));
  } catch (e) {
    if (e.code === 403) user.paused = true; // user blocked the bot
    else throw e;
  } finally {
    for (const t of tasks) user.sent[t.key] = today;
    await saveUser(env, user);
  }
}
