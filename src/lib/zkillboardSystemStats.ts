import { finiteOrNull, isRecord } from '@/engine/guards';

export interface SystemWeek {
  kills: number;
  pilots: number;
  corporations: number;
  alliances: number;
  ships: number;
}

export interface SystemMonth {
  year: number;
  month: number;
  ships: number;
}

export interface SystemTopEntry {
  id: number;
  name: string;
  kills: number;
}

export interface SystemTopLists {
  ships: SystemTopEntry[];
  corporations: SystemTopEntry[];
  alliances: SystemTopEntry[];
  locations: SystemTopEntry[];
}

export interface SystemStats {
  week: SystemWeek | null;
  soloRatio: number | null;
  avgGangSize: number | null;
  weekHours: number[][] | null;
  months: SystemMonth[];
  topLists: SystemTopLists;
}

const STAT_MONTHS = 12;
const HOURS_PER_DAY = 24;
const DAYS_PER_WEEK = 7;

function countOf(value: unknown): number | null {
  return isRecord(value) ? finiteOrNull(value.count) : null;
}

function parseWeek(value: unknown): SystemWeek | null {
  if (!isRecord(value)) return null;
  const kills = countOf(value.kills);
  const pilots = countOf(value.characters);
  const corporations = countOf(value.corporations);
  const alliances = countOf(value.alliances);
  const ships = countOf(value.ships);
  return kills === null ||
    pilots === null ||
    corporations === null ||
    alliances === null ||
    ships === null
    ? null
    : { kills, pilots, corporations, alliances, ships };
}

function parseWeekHours(value: unknown): number[][] | null {
  if (!isRecord(value)) return null;
  let found = false;
  const week = Array.from({ length: DAYS_PER_WEEK }, (_, day) => {
    const row = value[String(day)];
    const hours: Record<string, unknown> | null = Array.isArray(row)
      ? { ...row }
      : isRecord(row)
        ? row
        : null;
    if (hours) found = true;
    return Array.from({ length: HOURS_PER_DAY }, (_, hour) => finiteOrNull(hours?.[hour]) ?? 0);
  });
  return found ? week : null;
}

function parseMonths(value: unknown): SystemMonth[] {
  if (!isRecord(value)) return [];
  const months: SystemMonth[] = [];
  for (const entry of Object.values(value)) {
    if (!isRecord(entry)) continue;
    const year = finiteOrNull(entry.year);
    const month = finiteOrNull(entry.month);
    const ships = finiteOrNull(entry.shipsDestroyed);
    if (year !== null && month !== null && ships !== null) months.push({ year, month, ships });
  }
  return months.sort((a, b) => a.year - b.year || a.month - b.month).slice(-STAT_MONTHS);
}

function parseTopList(topLists: unknown, type: string): SystemTopEntry[] {
  if (!Array.isArray(topLists)) return [];
  const list: unknown = topLists.find((entry) => isRecord(entry) && entry.type === type);
  if (!isRecord(list) || !Array.isArray(list.values)) return [];
  const entries: SystemTopEntry[] = [];
  for (const entry of list.values) {
    if (!isRecord(entry)) continue;
    const id = finiteOrNull(entry.id);
    const kills = finiteOrNull(entry.kills);
    if (id === null || kills === null || typeof entry.name !== 'string' || !entry.name) continue;
    entries.push({ id, name: entry.name, kills });
  }
  return entries;
}

export function parseSystemStats(body: unknown): SystemStats | null {
  if (!isRecord(body) || body.type !== 'solarSystemID') return null;
  return {
    week: parseWeek(body.activepvp),
    soloRatio: finiteOrNull(body.soloRatio),
    avgGangSize: finiteOrNull(body.avgGangSize),
    weekHours: parseWeekHours(body.activity),
    months: parseMonths(body.months),
    topLists: {
      ships: parseTopList(body.topLists, 'shipType'),
      corporations: parseTopList(body.topLists, 'corporation'),
      alliances: parseTopList(body.topLists, 'alliance'),
      locations: parseTopList(body.topLists, 'location'),
    },
  };
}
