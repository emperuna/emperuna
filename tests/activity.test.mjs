import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { fetchActivity } from '../scripts/github.mjs';
import { renderSkyline, summarize } from '../scripts/skyline.mjs';
import { readViews, updateActivity, updateAlt } from '../scripts/update-activity.mjs';

function calendar(start, length, n = 0) {
  return Array.from({ length }, (_, i) => ({
    date: new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10),
    n,
  }));
}

test('keeps zero days and the partial last week across a year boundary', () => {
  const days = calendar('2025-12-14', 367, 1);
  days[0].n = 0;
  const data = summarize({ days, views: 312, followers: 12, stars: 6 });
  assert.equal(data.weeks.length, 53);
  assert.equal(data.weeks[0].n, 6);
  assert.equal(data.weeks.at(-1).n, 3);
  assert.equal(data.total, 366);
  assert.match(data.alt, /December 15, 2026.*366 contributions, 312 profile views/);
  for (const theme of ['dark', 'light']) {
    const svg = renderSkyline(data, theme);
    assert.match(svg, /Dec 2025 – Dec 2026/);
    assert.match(svg, /2026-12-13 – 2026-12-15/);
    assert.equal(svg, renderSkyline(data, theme));
  }
});

test('handles an empty year and rejects incomplete or duplicated dates', () => {
  const days = calendar('2024-01-01', 366);
  const stats = { days, views: 0, followers: 0, stars: 0 };
  const svg = renderSkyline(summarize(stats), 'light');
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
  assert.match(svg, /0 contributions/);
  assert.throws(() => summarize({ ...stats, days: [] }));
  days[1] = days[0];
  assert.throws(() => summarize(stats));
});

test('uses the visible Komarev count and updates only the skyline description', () => {
  assert.equal(readViews('<text>Profile views</text><text x="3">1,024</text><text>1,024</text>'), 1024);
  assert.throws(() => readViews('<text>Service unavailable</text>'));
  const old = '<img src="assets/skyline-light.svg" width="100%" alt="Old" />';
  assert.equal(updateAlt(old, 'New'), old.replace('Old', 'New'));
  assert.throws(() => updateAlt('unrelated text', 'New'));
});

test('regenerates both themes and the accessible description without changing other copy', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'profile-activity-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = pathToFileURL(dir + '/');
  const input = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  await mkdir(join(dir, 'assets'));
  await writeFile(join(dir, 'README.md'), input);
  const files = ['README.md', 'assets/skyline-dark.svg', 'assets/skyline-light.svg'];
  const read = () => Promise.all(files.map((file) => readFile(join(dir, file), 'utf8')));
  const stats = { days: calendar('2026-02-01', 365, 4), followers: 20, stars: 32, views: 3400 };
  await updateActivity(stats, root);
  const first = await read();
  assert.equal(first[0], updateAlt(input, summarize(stats).alt));
  assert.notEqual(first[1], first[2]);
  for (const svg of first.slice(1)) assert.ok(svg.includes(summarize(stats).alt));
  await updateActivity(stats, root);
  assert.deepEqual(await read(), first);
  await assert.rejects(updateActivity({ ...stats, days: [] }, root));
  assert.deepEqual(await read(), first);
});

test('paginates public repositories and rejects partial GraphQL results', async (t) => {
  const days = calendar('2025-12-14', 367, 1);
  const gqlDays = days.map(({ date, n }) => ({ date, contributionCount: n }));
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { cursor } = JSON.parse(options.body).variables;
    const user = {
      contributionsCollection: {
        contributionCalendar: {
          totalContributions: days.length,
          weeks: [{ contributionDays: gqlDays }],
        },
      },
      followers: { totalCount: 12 },
      repositories: {
        nodes: [{ stargazerCount: cursor ? 5 : 1 }],
        pageInfo: { hasNextPage: !cursor, endCursor: cursor ? null : 'page2' },
      },
    };
    return Response.json({ data: { user } });
  });
  const actual = await fetchActivity('test');
  assert.deepEqual(actual, { days, followers: 12, stars: 6 });
  assert.equal(fetchMock.mock.callCount(), 2);
  fetchMock.mock.mockImplementation(async () => Response.json({ errors: [{ message: 'Unavailable' }] }));
  await assert.rejects(fetchActivity('test'), /Unavailable/);
});
