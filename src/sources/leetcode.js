// LeetCode's public GraphQL endpoint. It is unofficial/undocumented, so callers
// must treat failures as soft (keep old data, warn, don't crash).
const ENDPOINT = 'https://leetcode.com/graphql';

async function gql(query, variables) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: 'https://leetcode.com',
      'User-Agent': 'Mozilla/5.0 (devtrack-bot)',
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`LeetCode HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(`LeetCode: ${json.errors[0].message}`);
  return json.data;
}

/** Most recent accepted submissions (LeetCode caps this at ~20). */
export async function getRecentAccepted(username, limit = 20) {
  const data = await gql(
    `query recent($username: String!, $limit: Int!) {
      recentAcSubmissionList(username: $username, limit: $limit) { title titleSlug timestamp }
    }`,
    { username, limit },
  );
  if (!data.recentAcSubmissionList) throw new Error(`LeetCode user "${username}" not found`);
  return data.recentAcSubmissionList.map((s) => ({
    title: s.title,
    slug: s.titleSlug,
    at: new Date(Number(s.timestamp) * 1000),
  }));
}

export async function getDifficulty(slug) {
  const data = await gql(
    `query q($slug: String!) { question(titleSlug: $slug) { difficulty } }`,
    { slug },
  );
  return data.question?.difficulty ?? 'Unknown';
}
