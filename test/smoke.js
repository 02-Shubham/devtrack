// Offline smoke test: mocks LeetCode/GitHub/Telegram and runs both jobs in DRY_RUN mode.
import { rm } from 'node:fs/promises';

process.env.DRY_RUN = '1';
process.env.HISTORY_PATH = 'test/.tmp-history.json';
process.env.LEETCODE_USERNAME = 'demo';
process.env.GITHUB_USERNAME = 'demo';
process.env.GH_STATS_TOKEN = 'x';
process.env.DASHBOARD_URL = 'https://example.com/dashboard';

const now = Date.now();
const hoursAgo = (h) => Math.floor((now - h * 3600_000) / 1000);
let solvedToday = false;

globalThis.fetch = async (url, opts) => {
  const body = JSON.parse(opts?.body ?? '{}');
  const ok = (data) => ({ ok: true, json: async () => ({ data }) });
  if (String(url).includes('leetcode')) {
    if (body.query.includes('recentAcSubmissionList')) {
      const subs = [
        { title: 'Two Sum', titleSlug: 'two-sum', timestamp: hoursAgo(26) },
        { title: 'Two Sum', titleSlug: 'two-sum', timestamp: hoursAgo(27) }, // duplicate same day
        { title: 'LRU Cache', titleSlug: 'lru-cache', timestamp: hoursAgo(50) },
        { title: 'Valid Anagram', titleSlug: 'valid-anagram', timestamp: hoursAgo(74) },
      ];
      if (solvedToday) subs.unshift({ title: 'Merge Intervals', titleSlug: 'merge-intervals', timestamp: hoursAgo(0.1) });
      return ok({ recentAcSubmissionList: subs });
    }
    const d = { 'two-sum': 'Easy', 'lru-cache': 'Medium', 'valid-anagram': 'Easy', 'merge-intervals': 'Medium' };
    return ok({ question: { difficulty: d[body.variables.slug] } });
  }
  if (String(url).includes('api.github.com')) {
    const n = Math.floor(Math.random() * 4);
    return ok({ user: { contributionsCollection: { totalCommitContributions: n, restrictedContributionsCount: 0, contributionCalendar: { totalContributions: n } } } });
  }
  throw new Error('Unexpected fetch ' + url);
};

const { remind } = await import('../src/jobs/remind.js');
const { weekly } = await import('../src/jobs/weekly.js');
const { loadHistory, currentStreak } = await import('../src/store.js');

console.log('\n### Reminder (nothing solved today yet)');
await remind();
let h = await loadHistory();
console.log('LeetCode streak (alive from yesterday):', currentStreak(h, 'leetcode'));

console.log('\n### Weekly report');
await weekly();

console.log('\n### After solving one today -> reminder should be silent for LeetCode');
solvedToday = true;
await remind({ final: true });
h = await loadHistory();
console.log('LeetCode streak now:', currentStreak(h, 'leetcode'));

await rm(process.env.HISTORY_PATH);
