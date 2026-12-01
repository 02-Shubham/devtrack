// All settings come from environment variables (GitHub Actions secrets/vars).
const env = process.env;

function int(name, fallback) {
  const v = parseInt(env[name] ?? '', 10);
  return Number.isFinite(v) ? v : fallback;
}

export const config = {
  telegramToken: env.TELEGRAM_BOT_TOKEN,
  telegramChatId: env.TELEGRAM_CHAT_ID,

  leetcodeUser: env.LEETCODE_USERNAME,
  githubUser: env.GITHUB_USERNAME,
  // PAT with read:user scope -> includes private contributions. Falls back to Actions token.
  githubToken: env.GH_STATS_TOKEN || env.GITHUB_TOKEN,

  goals: {
    leetcode: int('GOAL_LEETCODE', 1), // problems per day
    github: int('GOAL_GITHUB', 1),     // contributions per day
  },

  tzOffsetMinutes: int('TZ_OFFSET_MINUTES', 330), // IST = UTC+5:30
  dashboardUrl: env.DASHBOARD_URL || '',
  historyPath: env.HISTORY_PATH || 'data/history.json',
  dryRun: env.DRY_RUN === '1',
};

export function requireConfig(...keys) {
  const missing = keys.filter((k) => !config[k]);
  if (missing.length) throw new Error(`Missing config: ${missing.join(', ')}`);
}
