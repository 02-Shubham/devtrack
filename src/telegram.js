import { config, requireConfig } from './config.js';

const api = (method) => `https://api.telegram.org/bot${config.telegramToken}/${method}`;

export async function sendMessage(html) {
  if (config.dryRun) {
    console.log('--- [DRY RUN] Telegram message ---\n' + html + '\n----------------------------------');
    return;
  }
  requireConfig('telegramToken', 'telegramChatId');
  const res = await fetch(api('sendMessage'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: config.telegramChatId,
      text: html,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`Telegram: ${json.description}`);
}

/** Prints chat IDs of everyone who messaged the bot recently (setup helper). */
export async function printChatIds() {
  requireConfig('telegramToken');
  const json = await (await fetch(api('getUpdates'))).json();
  if (!json.ok) throw new Error(`Telegram: ${json.description}`);
  const chats = new Map();
  for (const u of json.result) {
    const chat = u.message?.chat;
    if (chat) chats.set(chat.id, chat.username || chat.first_name || chat.title);
  }
  if (!chats.size) console.log('No messages yet — open your bot in Telegram, send /start, then run this again.');
  for (const [id, name] of chats) console.log(`chat_id: ${id}  (${name})`);
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
