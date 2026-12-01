// GitHub GraphQL contributions (commits, PRs, issues, reviews; private ones too
// when the token belongs to you and "private contributions" is enabled on your profile).
export async function getContributions(username, token, start, end) {
  if (!token) throw new Error('No GitHub token (set GH_STATS_TOKEN)');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'devtrack-bot',
    },
    body: JSON.stringify({
      query: `query($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            totalCommitContributions
            restrictedContributionsCount
            contributionCalendar { totalContributions }
          }
        }
      }`,
      variables: { login: username, from: start.toISOString(), to: end.toISOString() },
    }),
  });
  if (!res.ok) throw new Error(`GitHub HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(`GitHub: ${json.errors[0].message}`);
  const c = json.data.user?.contributionsCollection;
  if (!c) throw new Error(`GitHub user "${username}" not found`);
  return {
    total: c.contributionCalendar.totalContributions,
    commits: c.totalCommitContributions + c.restrictedContributionsCount,
  };
}
