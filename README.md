# DevTrack Bot 🔥

A Telegram bot that tracks your daily **LeetCode** and **GitHub** activity, nudges you if you haven't hit your goal, and sends a **weekly report**. It runs free on GitHub Actions, with no server needed.

## What it does

| When (IST) | What |
|---|---|
| ~5:00 PM daily | Reminder, **only if** you haven't met today's goal |
| ~9:00 PM daily | Final reminder, only if still pending |
| ~9:15 PM Sunday | Weekly report: totals, Easy/Medium/Hard split, streaks, day-by-day table, trend vs last week |
| ~11:40 PM daily | Saves the day's data to `data/history.json` |

## Setup (≈10 minutes)

1. **Create the bot.** In Telegram, message **@BotFather**, send `/newbot` and copy the token.
2. **Say hi to your bot.** Open it and send `/start`.
3. **Get your chat ID** locally:
   ```bash
   TELEGRAM_BOT_TOKEN=xxx npm run chat-id
   ```
4. **Create a GitHub token** (for private contributions): GitHub → Settings → Developer settings → Personal access tokens → *Fine-grained* or *classic* with `read:user`.
   Also enable **"Include private contributions on my profile"** on your profile.
5. **Push this folder to a new GitHub repo.** A private repo is fine.
6. In the repo, go to **Settings → Secrets and variables → Actions**:
   - **Secrets:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `GH_STATS_TOKEN`
   - **Variables:** `LEETCODE_USERNAME`, `GH_USERNAME`, and optionally `GOAL_LEETCODE` (default 1), `GOAL_GITHUB` (default 1), `DASHBOARD_URL`
7. **Test it:** Actions tab → *DevTrack* → *Run workflow* → pick `weekly`.

## Change reminder times

Edit the `cron` lines in `.github/workflows/tracker.yml` (UTC; IST − 5:30) **and** the matching `case` lines below them.

## Local run

```bash
export LEETCODE_USERNAME=you GITHUB_USERNAME=you GH_STATS_TOKEN=ghp_xxx
DRY_RUN=1 npm run weekly        # prints the message instead of sending
npm test                         # offline test with mocked APIs
```

## Notes

- **The LeetCode API is unofficial.** If it fails, the bot sends the message with a ⚠️ line and your last saved data, and doesn't crash.
- LeetCode only exposes your **last 20 accepted** submissions. Every run merges them into history, so nothing gets lost unless you solve 20+ in one day.
- History commits are made by `github-actions[bot]`, so they **don't** count as your contributions.
- GitHub Actions cron can run 5–20 min late. Scheduled workflows pause after 60 days of no repo activity, but the history commits keep the repo active.

## Roadmap

- **v2:** multi-user via bot commands (`/connect`, `/remind 17:00`, `/goal`) with a webhook on Vercel and Supabase; Next.js dashboard
- **v3:** friend leaderboard, `/challenge`, streak freeze, Codeforces/WakaTime
