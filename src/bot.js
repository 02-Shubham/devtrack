// Handles Telegram commands sent to the webhook.
import { getUser, saveUser, newUser, addUserId, sync } from './store.js';
import { send, esc, COMMANDS } from './telegram.js';
import { parseTime, parseOffset, fmtTime, fmtOffset, local, dayRange, DAYS } from './time.js';
import { todayMessage, streakMessage, weeklyMessage, settingsMessage } from './reports.js';
import * as leetcode from './sources/leetcode.js';
import * as github from './sources/github.js';

const HELP = [
  '🤖 <b>DevTrack</b> — tracks your daily LeetCode + GitHub and reminds you.',
  '',
  ...COMMANDS.map(([c, d]) => `/${c} — ${esc(d)}`),
].join('\n');

const WELCOME = (name) => [
  `👋 Hi ${esc(name)}! Let's set you up:`,
  '',
  '1️⃣ /leetcode <i>your_username</i>',
  '2️⃣ /github <i>your_username</i>',
  '3️⃣ /remind 17:00 21:00  (your reminder times)',
  '',
  "Defaults: reminders at 5 PM and 9 PM IST, 1 problem + 1 contribution a day, weekly report Sunday 9 PM. I only remind you if you haven't hit your goal yet.",
  '',
  'Type /help for all commands.',
  '',
  '<i>Note: I check messages every ~15 minutes, so replies can take a little while.</i>',
].join('\n');

export async function handleUpdate(env, update) {
  const msg = update.message ?? update.edited_message;
  const text = msg?.text?.trim();
  if (!text || !text.startsWith('/')) return;
  const chatId = msg.chat.id;

  const allowed = (env.ALLOWED_CHAT_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (allowed.length && !allowed.includes(String(chatId))) {
    return send(env, chatId, 'Sorry, this bot is private.');
  }

  const [rawCmd, ...args] = text.split(/\s+/);
  const cmd = rawCmd.slice(1).split('@')[0].toLowerCase();

  let user = await getUser(env, chatId);
  if (!user) {
    user = newUser(chatId, msg.from?.first_name ?? 'there');
    await saveUser(env, user);
    await addUserId(env, chatId);
    if (cmd === 'start') return send(env, chatId, WELCOME(user.name));
  }

  try {
    const reply = await (handlers[cmd] ?? unknown)(env, user, args);
    await saveUser(env, user);
    if (reply) await send(env, chatId, reply);
  } catch (e) {
    console.error(e);
    await send(env, chatId, `⚠️ ${esc(e.message)}`);
  }
}

const unknown = () => `I don't know that command. Try /help`;

const handlers = {
  start: (env, u) => WELCOME(u.name),
  help: () => HELP,
  settings: (env, u) => settingsMessage(u),

  async leetcode(env, u, [name]) {
    if (!name) return 'Usage: /leetcode <i>username</i>   (use /leetcode off to unlink)';
    if (name === 'off') { u.leetcode = null; return 'LeetCode unlinked.'; }
    await leetcode.getRecentAccepted(name, 1); // throws if the user doesn't exist
    u.leetcode = name;
    const w = await sync(env, u, 7); // backfill last week
    return `✅ LeetCode linked: <code>${esc(name)}</code>\n\n${todayMessage(u, w)}`;
  },

  async github(env, u, [name]) {
    if (!name) return 'Usage: /github <i>username</i>   (use /github off to unlink)';
    if (name === 'off') { u.github = null; return 'GitHub unlinked.'; }
    name = name.replace(/^@/, '').replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
    const { start, end } = dayRange(local(u.tz).key, u.tz);
    await github.getContributions(name, env.GH_STATS_TOKEN, start, end); // validates
    u.github = name;
    const w = await sync(env, u, 7);
    return `✅ GitHub linked: <code>${esc(name)}</code>\n\n${todayMessage(u, w)}`;
  },

  remind(env, u, args) {
    if (!args.length) {
      return `⏰ Reminders: ${u.remind.length ? u.remind.map(fmtTime).join(', ') : 'off'}\n\nChange: /remind 17:00 21:30\nTurn off: /remind off`;
    }
    if (args[0] === 'off') { u.remind = []; return '🔕 Daily reminders turned off. Turn on again with /remind 17:00'; }
    const times = args.map(parseTime);
    const bad = args.filter((_, i) => times[i] === null);
    if (bad.length) return `Couldn't read: ${esc(bad.join(', '))}\nUse 24h like <code>17:00</code> or <code>5:30pm</code>.`;
    if (times.length > 4) return 'Max 4 reminders a day.';
    u.remind = [...new Set(times)].sort((a, b) => a - b);
    for (const k of Object.keys(u.sent)) if (k.startsWith('r:')) delete u.sent[k]; // new times can fire today
    return `✅ I'll remind you at ${u.remind.map(fmtTime).join(', ')} (${fmtOffset(u.tz)}) — only if your goal isn't done yet.`;
  },

  goal(env, u, [what, n]) {
    const field = { leetcode: 'leetcode', lc: 'leetcode', github: 'github', gh: 'github' }[what?.toLowerCase()];
    const num = Number(n);
    if (!field || !Number.isInteger(num) || num < 1 || num > 50) {
      return `Current goals: ${u.goals.leetcode} LeetCode · ${u.goals.github} GitHub per day\n\nChange: /goal leetcode 2  or  /goal github 3`;
    }
    u.goals[field] = num;
    return `🎯 Goal set: ${num} ${field === 'leetcode' ? 'LeetCode problem' : 'GitHub contribution'}${num > 1 ? 's' : ''} per day.`;
  },

  weekly(env, u, [day, time]) {
    if (day === 'off') { u.weekly = null; return 'Weekly report turned off.'; }
    const d = DAYS.indexOf(day?.toLowerCase().slice(0, 3));
    const t = parseTime(time ?? '21:00');
    if (d < 0 || t === null) return 'Usage: /weekly sun 21:00   or   /weekly off';
    u.weekly = { day: d, time: t };
    delete u.sent.weekly;
    return `📊 Weekly report every ${DAYS[d].toUpperCase()} at ${fmtTime(t)}.`;
  },

  timezone(env, u, [tz]) {
    const v = parseOffset(tz ?? '');
    if (v === null) return `Your timezone: ${fmtOffset(u.tz)}\n\nChange: /timezone +5:30  (India), /timezone -5 (New York), /timezone 0 (London)`;
    u.tz = v;
    u.sent = {};
    return `🌍 Timezone set to ${fmtOffset(v)}. Local time now: ${fmtTime(local(v).minutes)}`;
  },

  stop(env, u) { u.paused = true; return '⏸ Reminders paused. /resume to turn them back on.'; },
  resume(env, u) { u.paused = false; return '▶️ Reminders resumed.'; },

  async today(env, u) {
    if (!u.leetcode && !u.github) return 'Link an account first: /leetcode username or /github username';
    return todayMessage(u, await sync(env, u, 1));
  },
  async streak(env, u) {
    if (!u.leetcode && !u.github) return 'Link an account first: /leetcode username or /github username';
    return streakMessage(u, await sync(env, u, 2));
  },
  async week(env, u) {
    if (!u.leetcode && !u.github) return 'Link an account first: /leetcode username or /github username';
    return weeklyMessage(u, await sync(env, u, 3));
  },
};
