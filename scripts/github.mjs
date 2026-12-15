const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';

const ACTIVITY_QUERY = `
  query Activity($cursor: String) {
    user(login: "emperuna") {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
      followers {
        totalCount
      }
      repositories(
        first: 100
        after: $cursor
        ownerAffiliations: OWNER
        visibility: PUBLIC
      ) {
        nodes { stargazerCount }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
`;

/** Read public contribution, follower, and repository star statistics. */
export async function fetchActivity(token) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new TypeError('A GitHub token is required');
  }

  let cursor = null;
  let followers;
  let calendar;
  let stars = 0;

  do {
    const response = await fetch(GITHUB_GRAPHQL_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: ACTIVITY_QUERY, variables: { cursor } }),
    });

    if (!response.ok) {
      throw new Error(`GitHub GraphQL request failed (${response.status})`);
    }

    const result = await response.json();
    if (result.errors?.length) {
      throw new Error(`GitHub GraphQL error: ${result.errors.map((error) => error.message).join('; ')}`);
    }

    const user = result.data?.user;
    const repositories = user?.repositories;
    if (!user || !repositories || !Array.isArray(repositories.nodes)) {
      throw new Error('GitHub GraphQL response is missing user activity data');
    }

    if (calendar === undefined) {
      calendar = user.contributionsCollection?.contributionCalendar;
      followers = user.followers?.totalCount;
      if (
        !calendar ||
        !Array.isArray(calendar.weeks) ||
        !Number.isInteger(calendar.totalContributions)
      ) {
        throw new Error('GitHub GraphQL response is missing contribution calendar data');
      }
      if (!Number.isInteger(followers)) {
        throw new Error('GitHub GraphQL response is missing follower count');
      }
    }

    for (const repository of repositories.nodes) {
      if (!Number.isInteger(repository.stargazerCount)) {
        throw new Error('GitHub GraphQL response contains an invalid repository star count');
      }
      stars += repository.stargazerCount;
    }

    const { hasNextPage, endCursor } = repositories.pageInfo ?? {};
    if (typeof hasNextPage !== 'boolean' || (hasNextPage && (!endCursor || endCursor === cursor))) {
      throw new Error('GitHub GraphQL repository pagination did not advance');
    }
    cursor = hasNextPage ? endCursor : null;
  } while (cursor !== null);

  const days = calendar.weeks
    .flatMap((week) => week.contributionDays)
    .map((day) => ({
      date: day.date,
      n: day.contributionCount,
    }));
  days.sort((a, b) => a.date.localeCompare(b.date));

  if (
    days.some((day) => !/^\d{4}-\d{2}-\d{2}$/.test(day.date) || !Number.isInteger(day.n) || day.n < 0)
  ) {
    throw new Error('GitHub GraphQL response contains an invalid contribution day');
  }
  if (days.reduce((sum, day) => sum + day.n, 0) !== calendar.totalContributions) {
    throw new Error('Contribution calendar day counts do not match totalContributions');
  }

  return { days, followers, stars };
}
