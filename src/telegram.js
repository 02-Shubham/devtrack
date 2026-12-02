const api = (env, method) => `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;

export async function call(env, method, payload) {
  const res = await fetch(api(env, method), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!json.ok) {
    const err = new Error(`Telegram ${method}: ${json.description}`);
    err.code = json.error_code;
    throw err;
  }
  return json.result;
}

export const send = (env, chatId, html) =>
  call(env, 'sendMessage', { chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true });

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const COMMANDS = [
  ['today', "Today's progress"],
  ['streak', 'Your current streaks'],
  ['week', 'Weekly report right now'],
  ['remind', 'Set reminder times, e.g. /remind 17:00 21:30'],
  ['goal', 'Daily goal, e.g. /goal leetcode 2'],
  ['leetcode', 'Link LeetCode username'],
  ['github', 'Link GitHub username'],
  ['weekly', 'Weekly report day/time, e.g. /weekly sun 21:00'],
  ['timezone', 'Your timezone, e.g. /timezone +5:30'],
  ['settings', 'Show your settings'],
  ['stop', 'Pause all reminders'],
  ['resume', 'Resume reminders'],
  ['help', 'All commands'],
];
