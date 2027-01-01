#!/usr/bin/env node

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  isUsableDay,
  sampleTypes,
  summarize,
  toWindows,
  typeDays,
  windowStats,
} from './lib/hubFillCheck.mjs';

const HUBS = {
  jita: { stationId: 60003760, regionId: 10000002 },
  amarr: { stationId: 60008494, regionId: 10000043 },
  dodixie: { stationId: 60011866, regionId: 10000032 },
  rens: { stationId: 60004588, regionId: 10000030 },
  hek: { stationId: 60005686, regionId: 10000042 },
};
const AGENT = 'hub-fill-check/1.0 (read-only script)';
const ESI_HEADERS = {
  'User-Agent': AGENT,
  'X-User-Agent': AGENT,
  'X-Compatibility-Date': '2026-11-19',
};
const REQUEST_GAP_MS = 250;

const { values: options } = parseArgs({
  options: {
    from: { type: 'string', default: '2026-12-03' },
    to: { type: 'string', default: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10) },
    hubs: { type: 'string', default: Object.keys(HUBS).join(',') },
    sample: { type: 'string', default: '150' },
    cache: { type: 'string' },
  },
});

async function cached(name, load) {
  if (!options.cache) return load();
  const file = path.join(options.cache, name);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    const value = await load();
    mkdirSync(options.cache, { recursive: true });
    writeFileSync(file, JSON.stringify(value));
    return value;
  }
}

async function getJson(url, headers) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(url, { headers });
    if (response.ok) {
      const errorsLeft = Number(response.headers.get('x-esi-error-limit-remain') ?? 100);
      const tokensLeft = Number(response.headers.get('x-ratelimit-remaining') ?? 100);
      if (errorsLeft < 20 || tokensLeft < 20) await sleep(60_000);
      return response.json();
    }
    if (response.status === 404) return null;
    if (attempt === 3) throw new Error(`${response.status} for ${url}`);
    await sleep(Number(response.headers.get('retry-after') ?? 10) * 1000);
  }
}

function datesBetween(from, to) {
  const dates = [];
  for (let ms = Date.parse(from); ms <= Date.parse(to); ms += 86_400_000) {
    dates.push(new Date(ms).toISOString().slice(0, 10));
  }
  return dates;
}

async function loadDays(stationId) {
  const days = [];
  for (const date of datesBetween(options.from, options.to)) {
    const day = await cached(`day-${stationId}-${date}.json`, () =>
      getJson(`https://data.neocomdesk.com/hub-activity/${stationId}/${date}.json`, {
        'User-Agent': AGENT,
      })
    );
    if (isUsableDay(day)) days.push(day);
    else console.error(`left out ${stationId} ${date}: ${day?.spanMinutes ?? 'no'} minutes`);
  }
  return days;
}

async function loadHistory(regionId, typeId) {
  const rows = await cached(`history-${regionId}-${typeId}.json`, async () => {
    await sleep(REQUEST_GAP_MS);
    return getJson(
      `https://esi.evetech.net/markets/${regionId}/history?type_id=${typeId}`,
      ESI_HEADERS
    );
  });
  return new Map((rows ?? []).map((row) => [row.date, row]));
}

const pooled = { 1: [], 7: [] };
const report = {};
for (const name of options.hubs.split(',')) {
  const { stationId, regionId } = HUBS[name];
  let days = await loadDays(stationId);
  const typeIds = sampleTypes(days, Number(options.sample));
  const histories = new Map();
  for (const typeId of typeIds) histories.set(typeId, await loadHistory(regionId, typeId));
  const lastTraded = [...histories.values()]
    .flatMap((history) => [...history.keys()])
    .reduce((latest, date) => (date > latest ? date : latest), '');
  days = days.filter((day) => day.day <= lastTraded);

  report[name] = {
    days: days.length,
    from: days[0]?.day,
    to: days.at(-1)?.day,
    coveredMinutesMin: Math.min(...days.map((day) => day.spanMinutes)),
    types: typeIds.length,
  };
  for (const size of [1, 7]) {
    const windows = typeIds.map((typeId) =>
      toWindows(typeDays(days, typeId, histories.get(typeId)), size).map(windowStats)
    );
    report[name][`window${size}`] = summarize(windows);
    pooled[size].push(...windows);
  }
  console.error(`${name} done`);
}
report.all = { window1: summarize(pooled[1]), window7: summarize(pooled[7]) };
console.log(JSON.stringify(report, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v), 2));
