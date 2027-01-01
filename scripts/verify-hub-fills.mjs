#!/usr/bin/env node

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { fetchEsiProbe } from './lib/bakeEsiProbe.mjs';
import { USER_AGENT } from './lib/constants.mjs';
import {
  PLEX_TYPE_ID,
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
const PLEX_REGION_ID = 19000001;
const WINDOW_DAYS = [1, 7, 14];
const REQUEST_GAP_MS = 250;
const DAY_MS = 86_400_000;

const { values: options } = parseArgs({
  options: {
    from: { type: 'string', default: '2026-12-03' },
    to: { type: 'string', default: new Date(Date.now() - DAY_MS).toISOString().slice(0, 10) },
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
    if (value !== null) {
      mkdirSync(options.cache, { recursive: true });
      writeFileSync(file, JSON.stringify(value));
    }
    return value;
  }
}

async function fetchDay(stationId, date) {
  const url = `https://data.neocomdesk.com/hub-activity/${stationId}/${date}.json`;
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

function datesBetween(from, to) {
  const dates = [];
  for (let ms = Date.parse(from); ms <= Date.parse(to); ms += DAY_MS) {
    dates.push(new Date(ms).toISOString().slice(0, 10));
  }
  return dates;
}

async function loadDays(stationId) {
  const days = [];
  for (const date of datesBetween(options.from, options.to)) {
    const day = await cached(`day-${stationId}-${date}.json`, () => fetchDay(stationId, date));
    if (isUsableDay(day)) days.push(day);
    else console.error(`left out ${stationId} ${date}: ${day?.spanMinutes ?? 'no'} minutes`);
  }
  return days;
}

async function loadHistory(regionId, typeId) {
  const rows = await cached(`history-${regionId}-${typeId}-${options.to}.json`, async () => {
    await sleep(REQUEST_GAP_MS);
    const response = await fetchEsiProbe(
      `https://esi.evetech.net/markets/${regionId}/history?type_id=${typeId}`
    );
    return response.status === 404 ? [] : response.json();
  });
  return new Map(rows.map((row) => [row.date, row]));
}

const pooled = new Map();
const report = {};
const plexFills = new Map();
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
  for (const row of typeDays(days, PLEX_TYPE_ID, new Map())) {
    plexFills.set('units', (plexFills.get('units') ?? 0) + row.sell + row.buy);
  }

  report[name] = {
    days: days.length,
    from: days[0]?.day,
    to: days.at(-1)?.day,
    coveredMinutesMin: Math.min(...days.map((day) => day.spanMinutes)),
    types: typeIds.length,
  };
  for (const size of WINDOW_DAYS) {
    const windows = typeIds.map((typeId) =>
      toWindows(typeDays(days, typeId, histories.get(typeId)), size).map(windowStats)
    );
    report[name][`window${size}`] = summarize(windows);
    report[name][`window${size}TopThird`] = summarize(
      windows.slice(0, Math.ceil(windows.length / 3))
    );
    pooled.set(size, [...(pooled.get(size) ?? []), ...windows]);
    if (size === 7) {
      report[name].overWeeks = windows.flatMap((weeks, i) =>
        weeks
          .filter((w) => w.over)
          .map((w) => ({ typeId: typeIds[i], fills: w.sell + w.buy, volume: w.volume }))
      );
    }
  }
  console.error(`${name} done`);
}
report.all = Object.fromEntries(
  WINDOW_DAYS.map((size) => [`window${size}`, summarize(pooled.get(size))])
);
const plexHistory = await loadHistory(PLEX_REGION_ID, PLEX_TYPE_ID);
const plexVolume = datesBetween(options.from, options.to).reduce(
  (total, date) => total + (plexHistory.get(date)?.volume ?? 0),
  0
);
report.plexShareOfItsRegion = plexFills.get('units') / plexVolume;
console.log(JSON.stringify(report, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v), 2));
