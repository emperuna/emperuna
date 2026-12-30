import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { fetchActivity } from './github.mjs';
import { renderSkyline, summarize } from './skyline.mjs';

const defaultOutput = new URL('../generated/', import.meta.url);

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

export async function updateActivity({ days, followers, stars, views }, directory = defaultOutput) {
  const data = summarize({ days, followers, stars, views });
  const dark = renderSkyline(data, 'dark');
  const light = renderSkyline(data, 'light');
  const output = new URL(directory);
  if (!output.pathname.endsWith('/')) output.pathname += '/';
  await mkdir(output, { recursive: true });
  await Promise.all([
    writeFile(new URL('skyline-dark.svg', output), dark),
    writeFile(new URL('skyline-light.svg', output), light),
  ]);
}

if (import.meta.main) {
  const [github, views] = await Promise.all([fetchActivity(process.env.GITHUB_TOKEN), fetchViews()]);
  const output = process.argv[2] ? pathToFileURL(process.argv[2]) : defaultOutput;
  await updateActivity({ ...github, views }, output);
}
