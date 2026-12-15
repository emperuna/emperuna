// Regenerate the checked-in light and dark charts with scripts/update-activity.mjs.
const format = (n) => n.toLocaleString('en-US');
const dateText = (date, month = 'long') =>
  new Date(date).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month,
    year: 'numeric',
    ...(month === 'long' && { day: 'numeric' }),
  });

export function summarize({ days, views, followers, stars }) {
  // GitHub includes the start of the first Sunday–Saturday week and part of this week.
  if (
    days.length < 365 ||
    days.length > 373 ||
    ![views, followers, stars].every((n) => Number.isSafeInteger(n) && n >= 0)
  ) {
    throw new Error('Incomplete activity snapshot');
  }
  const weeks = [];
  let total = 0;
  const first = days[0].date;
  const last = days.at(-1).date;
  for (const [i, { date, n }] of days.entries()) {
    if (Date.parse(date) !== Date.parse(first) + i * 86400000 || !Number.isSafeInteger(n) || n < 0) {
      throw new Error('Expected consecutive daily contribution counts');
    }
    if (i === 0 || new Date(date).getUTCDay() === 0) {
      weeks.push({ from: date, n: 0 });
    }
    weeks.at(-1).to = date;
    weeks.at(-1).n += n;
    total += n;
  }
  const alt = `Weekly GitHub activity for the year through ${dateText(last)}. ${format(total)} contributions, ${format(views)} profile views, ${format(followers)} followers and ${format(stars)} stars earned.`;
  return { first, last, weeks, total, views, followers, stars, alt };
}

const icons = {
  pulse: 'M3 7h2v6H3zM7 4h2v9H7zM11 2h3v11h-3z',
  eye: 'M5 3h6v1H5zM3 4h2v1H3zM11 4h2v1h-2zM2 5h1v1H2zM13 5h1v1h-1zM1 6h1v1H1zM14 6h1v1h-1zM0 7h1v2H0zM15 7h1v2h-1zM1 9h1v1H1zM14 9h1v1h-1zM2 10h1v1H2zM13 10h1v1h-1zM3 11h2v1H3zM11 11h2v1h-2zM5 12h6v1H5zM6 5h4v1h1v4h-1v1H6v-1H5V6h1zM7 7v2h2V7z',
  people:
    'M3 1h4v1h1v4H7v1H3V6H2V2h1zM4 2v4h2V2zM10 1h3v1h1v4h-1v1h-3V6h2V2h-2zM2 8h6v1h1v1h1v4H8v-4H2v4H0v-4h1V9h1zM11 8h3v1h1v1h1v4h-2v-4h-1V9h-2z',
  star: 'M7 1h2v2h1v2h1v1h4v1h-1v1h-1v1h-1v2h1v3h1v1h-1v-1h-2v-1H9v-1H7v1H5v1H3v1H2v-1h1v-3h1V9H3V8H2V7H1V6h4V5h1V3h1z',
};
function icon(id, x, y, size, fill) {
  return `<path d="${icons[id]}" fill="${fill}" fill-rule="evenodd" transform="translate(${x} ${y}) scale(${size / 16})"/>`;
}

const dark = {
  text: '#e6edf3',
  muted: '#9daabe',
  line: '#283341',
  water: '#3b5277',
  accent: '#81abff',
  gold: '#ffcd82',
  tower: ['#d9e9ff', '#729ff9', '#365994'],
  roof: '#a2c4ff',
  shadow: '#16346a',
  window: '#bdd7ff',
};
const light = {
  text: '#1f2328',
  muted: '#59636e',
  line: '#d9e0ec',
  water: '#c0cde4',
  accent: '#285aca',
  gold: '#ab6100',
  tower: ['#1945b3', '#3d6bd7', '#92b2f7'],
  roof: '#214fac',
  shadow: '#0d3273',
  window: '#d0deff',
};

// Scale the bars with their container but keep the labels at readable font sizes.
const round = (n) => +n.toFixed(2);
const percent = (fraction) => (100 * fraction).toFixed(4) + '%';
const baseline = 164;
const plotHeight = 116;
const noise = (seed) => {
  const v = Math.sin(seed * 7.916 + 2.34) * 382.861;
  return v - Math.floor(v);
};
function tower(week, i, count, scale, colors) {
  // Each week occupies one unit. A fixed seed keeps windows and ripples stable.
  const x = i + 0.11;
  const w = 0.78;
  const height = Math.max(1, Math.round(week.n * scale));
  const top = baseline - height;
  const parts = [`<g><title>${week.from} – ${week.to} · ${week.n} contributions</title>`];
  function rect(left, y, width, h, fill, opacity = 1) {
    parts.push(
      `<rect x="${percent(left / count)}" y="${round(y)}" width="${percent(width / count)}" height="${round(h)}" fill="${fill}" opacity="${round(opacity)}"/>`,
    );
  }
  if (!week.n) {
    rect(x, baseline - 1, w, 1, colors.muted, 0.75);
  } else {
    rect(x, top, w, height, 'url(#tower)');
    rect(x, top, w, Math.min(2.35, height), colors.roof);
    if (height > 8) {
      rect(x + w * 0.78, top + 2, w * 0.22, height - 2, colors.shadow, 0.25);
      for (let y = top + 5; y < baseline - 3; y += 5) {
        if (noise(i * 317 + y) > 0.54) rect(x + w * 0.18, y, w * 0.25, 1.65, colors.window, 0.38);
        if (noise(i * 331 + y) > 0.72) rect(x + w * 0.53, y, w * 0.18, 1.65, colors.window, 0.3);
      }
    }
    for (let j = 0; j < 5; j++) {
      const seed = i * 56 + j;
      const opacity = (1 - j * 0.19) * (0.26 + 0.12 * noise(seed)) * Math.min(1, height / 26);
      const shift = (noise(seed + 0.61) - 0.5) * 0.7;
      if (opacity > 0.035)
        rect(
          i + 0.5 + shift - w * 0.4,
          baseline + 2 + j * 3.1,
          w * (0.32 + 0.82 * noise(seed + 2)),
          1.75,
          colors.accent,
          opacity,
        );
    }
  }
  return parts.join('') + '</g>';
}

function monthLabels(weeks) {
  const labels = [];
  for (const [i, week] of weeks.entries()) {
    const month = week.from.slice(0, 7);
    if (labels.at(-1)?.month !== month) labels.push({ i, month });
  }
  // Drop a partial edge month when its neighbour would overlap it.
  if (labels[1].i < 3) labels.shift();
  if (weeks.length - labels.at(-1).i < 2) labels.pop();
  return labels
    .map(({ i, month }, index) => {
      const first = index === 0,
        last = index === labels.length - 1;
      const pos = first ? '0%' : last ? '100%' : percent((i + 0.5) / weeks.length);
      const anchor = first ? 'start' : last ? 'end' : 'middle';
      const name = new Date(month + '-01').toLocaleDateString('en-US', {
        timeZone: 'UTC',
        month: 'short',
      });
      const cls = [index % 2 ? '' : 'half', index % 3 ? '' : 'quarter'].join(' ');
      return `<text class="${cls}" x="${pos}" y="197" text-anchor="${anchor}">${name}</text>`;
    })
    .join('\n');
}

function counters({ views, followers, stars }, c) {
  const items = [
    ['eye', views, 'Profile views', c.accent, 87],
    ['people', followers, 'Followers', c.accent, 63],
    ['star', stars, 'Stars earned', c.gold, 84],
  ];
  return items
    .map(([id, value, name, color, labelWidth], i) => {
      const number =
        value < 10000
          ? format(value)
          : value.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 });
      const width = number.length * 11;
      const x = -(28 + width + 7 + labelWidth) / 2;
      return `<svg x="${percent((i + 0.5) / 3)}" width="1" height="292" overflow="visible">
    <g class="inline">
      ${icon(id, x, 243, 21, color)}
      <text x="${x + 28 + width}" y="259" class="value" text-anchor="end">${number}</text>
      <text x="${x + 28 + width + 7}" y="259" font-size="15">${name.toLowerCase()}</text>
    </g>
    <g class="stacked">
      ${icon(id, -(width + 25) / 2, 232, 19, color)}
      <text x="${(width + 25) / 2}" y="248" class="value" text-anchor="end">${number}</text>
      <text text-anchor="middle" y="271" class="caption">${name}</text>
    </g>
  </svg>`;
    })
    .join('\n');
}

export function renderSkyline(data, theme) {
  const c = theme === 'dark' ? dark : light;
  const { weeks, total, first, last, alt } = data;
  const peak = Math.max(...weeks.map((w) => w.n));
  const scale = plotHeight / Math.max(2, peak);
  const rawStep = Math.max(1, peak / 2);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const tick = Math.floor(rawStep / magnitude) * magnitude;
  const guides = [2 * tick, tick, 0]
    .map((n) => {
      const y = round(baseline - n * scale);
      return `<text x="25" y="${round(y + 4)}" text-anchor="end">${n}</text>
    <line x1="34" x2="100%" y1="${y}" y2="${y}" stroke="${n ? c.line : c.water}" ${n ? 'stroke-dasharray="3 4"' : ''}/>`;
    })
    .join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="292" role="img" aria-labelledby="chart-title chart-desc" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif" fill="${c.muted}">
  <title id="chart-title">${format(total)} contributions in the past year</title>
  <desc id="chart-desc">${alt} From ${dateText(first)}. The busiest week had ${peak} contributions.</desc>
  <defs>
    <linearGradient id="tower" x1="0" y1="48" x2="0" y2="164" gradientUnits="userSpaceOnUse">
      <stop stop-color="${c.tower[0]}"/><stop offset=".59" stop-color="${c.tower[1]}"/><stop offset="1" stop-color="${c.tower[2]}"/>
    </linearGradient>
  </defs>
  <style>
    .short,.tight,.stacked{display:none}
    .title,.value{fill:${c.text};font-size:18px;font-weight:600}
    .title{font-size:20px}
    .caption{font-size:13px}
    @media(max-width:620px){
      .date,.inline,.months text{display:none}
      .stacked,.short,.months .half{display:block}
      .title{font-size:18px}
    }
    @media(max-width:359px){
      .title{font-size:17px}
      .months .half,.short{display:none}
      .months .quarter,.tight{display:block}
    }
    @media(max-width:310px){.caption{font-size:12px}}
  </style>
  ${icon('pulse', -3, 2, 24, c.accent)}
  <text class="title" x="28" y="21">${format(total)} contributions</text>
  <g text-anchor="end">
    <text class="date" font-size="14" x="100%" y="20">Weekly · ${dateText(first, 'short')} – ${dateText(last, 'short')}</text>
    <text class="short" font-size="13" x="100%" y="20">Weekly · Past year</text>
    <text class="tight" font-size="12" x="100%" y="20">Past year</text>
  </g>
  <g font-family="ui-monospace,SFMono-Regular,Consolas,Liberation Mono,monospace" font-size="12">
    ${guides}
    <svg class="months" x="34" width="calc(100% - 34px)" height="216" overflow="visible">
      ${monthLabels(weeks)}
    </svg>
  </g>
  <svg x="34" width="calc(100% - 34px)" height="188">
    ${weeks.map((w, i) => tower(w, i, weeks.length, scale, c)).join('\n    ')}
  </svg>
  <path d="M0 215.5H2000M0 291.5H2000" stroke="${c.line}" />
  <rect x="33.333%" y="235" width="1" height="36" fill="${c.line}"/>
  <rect x="66.667%" y="235" width="1" height="36" fill="${c.line}"/>
  ${counters(data, c)}
</svg>\n`;
}
