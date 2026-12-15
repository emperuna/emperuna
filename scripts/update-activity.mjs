import { readFile, writeFile } from 'node:fs/promises';
import { fetchActivity } from './github.mjs';
import { renderSkyline, summarize } from './skyline.mjs';

const root = new URL('../', import.meta.url);

// The badge repeats the same number for its drop shadow. Never treat a service
// error, placeholder, or changed response as a real zero.
export function readViews(svg) {
  const numbers = [...svg.matchAll(/<text\b[^>]*>\s*([\d,]+)\s*<\/text>/g)].map((match) =>
    Number(match[1].replaceAll(',', '')),
  );
  if (!Number.isSafeInteger(numbers[0]) || numbers.some((n) => n !== numbers[0])) {
    throw new Error('No unambiguous profile view count in the Komarev badge');
  }
  return numbers[0];
}

async function fetchViews() {
  // Komarev counts github-camo requests. A normal fetch reads the number only.
  // https://github.com/antonkomarev/github-profile-views-counter/blob/master/public/index.php
  const response = await fetch('https://komarev.com/ghpvc/?username=emperuna&style=flat-square', {
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Profile view service returned ${response.status}`);
  return readViews(await response.text());
}

export function updateAlt(markdown, alt) {
  const target = /(<img src="assets\/skyline-light\.svg"[^>]*\balt=")[^"]*"/;
  if (!target.test(markdown)) throw new Error('Missing skyline image in README.md');
  return markdown.replace(target, (_, prefix) => prefix + alt + '"');
}

export async function updateActivity({ days, followers, stars, views }, directory = root) {
  const data = summarize({ days, followers, stars, views });
  const readme = new URL('README.md', directory);
  const markdown = updateAlt(await readFile(readme, 'utf8'), data.alt);
  const dark = renderSkyline(data, 'dark');
  const light = renderSkyline(data, 'light');
  await Promise.all([
    writeFile(new URL('assets/skyline-dark.svg', directory), dark),
    writeFile(new URL('assets/skyline-light.svg', directory), light),
    writeFile(readme, markdown),
  ]);
}

if (import.meta.main) {
  const [github, views] = await Promise.all([fetchActivity(process.env.GITHUB_TOKEN), fetchViews()]);
  await updateActivity({ ...github, views });
}
