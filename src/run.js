// One "tick", run by GitHub Actions every 15 minutes:
//   1. read new Telegram messages (/remind, /goal, /today ...) and reply
//   2. send whatever reminders / weekly report are due
//   3. save everything to data/db.json (the workflow commits it back)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { handleUpdate } from './bot.js';
import { runScheduler } from './scheduler.js';
import { call, COMMANDS } from './telegram.js';

const DB_PATH = process.env.DB_PATH || 'data/db.json';

async function loadDb() {
  try {
    return JSON.parse(await readFile(DB_PATH, 'utf8'));
  } catch {
    return {};
  }
}

export async function tick() {
  const db = await loadDb();
  const env = {
    DB: {
      get: async (k) => db[k] ?? null,
      put: async (k, v) => void (db[k] = v),
    },
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    GH_STATS_TOKEN: process.env.GH_STATS_TOKEN || process.env.GITHUB_TOKEN,
    // Only you can use the bot unless you add more IDs (comma-separated).
    ALLOWED_CHAT_IDS: process.env.ALLOWED_CHAT_IDS || process.env.TELEGRAM_CHAT_ID || '',
  };
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error('TELEGRAM_BOT_TOKEN is not set');

  // First run only: register the command menu in Telegram.
  if (!db.commandsSet) {
    await call(env, 'setMyCommands', { commands: COMMANDS.map(([command, description]) => ({ command, description })) });
    db.commandsSet = true;
  }

  // 1. Commands sent since the last run
  const offset = (db.lastUpdateId ?? 0) + 1;
  const updates = await call(env, 'getUpdates', { offset, timeout: 0, allowed_updates: ['message'] });
  for (const u of updates) {
    try {
      await handleUpdate(env, u);
    } catch (e) {
      console.error('update failed:', e);
    }
    db.lastUpdateId = u.update_id;
  }
  if (updates.length) console.log(`Handled ${updates.length} message(s)`);

  // 2. Reminders / weekly report / nightly save
  await runScheduler(env);

  // 3. Persist
  await mkdir(dirname(DB_PATH), { recursive: true });
  await writeFile(DB_PATH, JSON.stringify(db, null, 2) + '\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  tick().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
