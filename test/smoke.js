// Offline test: fake Telegram/LeetCode/GitHub, runs real ticks against a temp db file. Run: npm test
import assert from 'node:assert/strict';
import { rm, readFile } from 'node:fs/promises';

process.env.DB_PATH = 'test/.tmp-db.json';
process.env.TELEGRAM_BOT_TOKEN = 'tg';
process.env.TELEGRAM_CHAT_ID = '42';
process.env.GH_STATS_TOKEN = 'gh';
await rm(process.env.DB_PATH, { force: true });

const { tick } = await import('../src/run.js');
const { runScheduler } = await import('../src/scheduler.js');
const { local } = await import('../src/time.js');

const todayKey = local(330).key;
const ist = (h, m = 0) => new Date(Date.parse(`${todayKey}T00:00:00Z`) - 330 * 60_000 + (h * 60 + m) * 60_000);
const ts = (d) => Math.floor(d.getTime() / 1000);

let inbox = []; // messages "sent by the user" waiting in Telegram
let nextUpdateId = 100;
const sent = [];
let solvedToday = [];

globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  const body = JSON.parse(opts.body ?? '{}');
  const ok = (data) => ({ ok: true, status: 200, json: async () => data });
  if (url.includes('api.telegram.org')) {
    if (url.endsWith('/getUpdates')) {
      const res = inbox.filter((u) => u.update_id >= body.offset);
      return ok({ ok: true, result: res });
    }
    if (url.endsWith('/sendMessage')) sent.push({ to: body.chat_id, text: body.text });
    return ok({ ok: true, result: true });
  }
  if (url.includes('leetcode.com')) {
    if (body.query.includes('recentAcSubmissionList')) {
      const y = ts(ist(-14));
      return ok({ data: { recentAcSubmissionList: [...solvedToday,
        { title: 'Two Sum', titleSlug: 'two-sum', timestamp: y },
        { title: 'LRU Cache', titleSlug: 'lru-cache', timestamp: y - 86400 }] } });
    }
    const d = { 'two-sum': 'Easy', 'lru-cache': 'Medium', 'merge-intervals': 'Medium' };
    return ok({ data: { question: { difficulty: d[body.variables.slug] } } });
  }
  if (url.includes('api.github.com')) {
    const isToday = local(330, new Date(body.variables.from)).key === todayKey;
    return ok({ data: { user: { contributionsCollection: { contributionCalendar: { totalContributions: isToday ? 0 : 3 } } } } });
  }
  throw new Error('unexpected fetch ' + url);
};

const msg = (text, chatId = 42) => inbox.push({ update_id: nextUpdateId++, message: { text, chat: { id: chatId }, from: { first_name: 'Shubham' } } });
const out = () => { const s = sent.splice(0); return s; };
const show = (label, msgs) => console.log(`\n### ${label}\n${msgs.map((m) => m.text).join('\n---\n') || '(no message)'}`);

// User types commands in Telegram, then the next GitHub run handles them all.
msg('/start');
msg('/leetcode shubham');
msg('/github shubham-dev');
msg('/remind 6:30pm 21:00');
msg('/start', 999); // a stranger
await tick();
let o = out();
show('tick 1 (commands)', o);
o = o.filter((m) => !/check-in|Last call|Weekly report/.test(m.text)); // a real-time reminder may also fire
assert.equal(o.length, 5);
assert.match(o.at(-1).text, /private/);
assert.match(o[3].text, /6:30 PM, 9:00 PM/);

await tick(); // same messages must not be handled twice
assert.equal(out().length, 0, 'no double replies');

const db = JSON.parse(await readFile(process.env.DB_PATH, 'utf8'));
assert.equal(db.lastUpdateId, 104);
// forget what the real-clock tick already sent, so the timed checks below are deterministic
const u = JSON.parse(db['user:42']); u.sent = {}; db['user:42'] = JSON.stringify(u);
await (await import('node:fs/promises')).writeFile(process.env.DB_PATH, JSON.stringify(db));

// Scheduler at specific times (uses db via a tick-like env)
const { readFile: rf, writeFile } = await import('node:fs/promises');
async function schedAt(h, m) {
  const d = JSON.parse(await rf(process.env.DB_PATH, 'utf8'));
  const env = { DB: { get: async (k) => d[k] ?? null, put: async (k, v) => void (d[k] = v) }, TELEGRAM_BOT_TOKEN: 'tg', GH_STATS_TOKEN: 'gh' };
  await runScheduler(env, ist(h, m));
  await writeFile(process.env.DB_PATH, JSON.stringify(d));
  return out();
}
assert.equal((await schedAt(18, 15)).length, 0, 'not yet');
// Simulate GitHub skipping the 18:30 and 18:45 runs -> 19:04 run still delivers it
o = await schedAt(19, 4);
show('19:04 (two runs skipped, still delivered)', o);
assert.match(o[0].text, /Daily check-in/);
assert.equal((await schedAt(19, 20)).length, 0, 'no duplicate');

solvedToday = [{ title: 'Merge Intervals', titleSlug: 'merge-intervals', timestamp: ts(ist(20)) }];
o = await schedAt(21, 2);
show('21:02 (LeetCode done, GitHub pending)', o);
assert.match(o[0].text, /Last call/);
assert.match(o[0].text, /✅ LeetCode: 1\/1/);

await rm(process.env.DB_PATH, { force: true });
console.log('\n✅ All checks passed');
