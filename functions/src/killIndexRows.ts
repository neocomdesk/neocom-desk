import { isId, isPlainRecord } from './guards.js';
import {
  KILL_SUMMARY_MAX_ATTACKERS,
  type KillIndexEntry,
  type KillIndexKind,
  type KillRow,
  type KillSummaryEntry,
  type LossRow,
} from './killIndexKeys.js';
import { DAY_MS, MINUTE_MS } from './timeConstants.js';

const MINUTES_PER_DAY = DAY_MS / MINUTE_MS;

const FITTED_FLAGS = [
  [11, 34],
  [92, 99],
  [125, 132],
] as const;

const ID_FIELD = {
  pilots: 'character_id',
  corporations: 'corporation_id',
  alliances: 'alliance_id',
} as const satisfies Record<KillIndexKind, string>;

export type KillIndexRows = Record<KillIndexKind, Map<number, KillIndexEntry>>;

export function emptyKillIndexRows(): KillIndexRows {
  return { pilots: new Map(), corporations: new Map(), alliances: new Map() };
}

const idOf = (value: unknown): number => (isId(value) ? value : 0);

function fitOf(items: unknown): number[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const slots: [number, number][] = [];
  for (const item of items) {
    if (!isPlainRecord(item) || !isId(item.flag) || !isId(item.item_type_id)) continue;
    const { flag, item_type_id: typeId } = item;
    if (!FITTED_FLAGS.some(([low, high]) => flag >= low && flag <= high)) continue;
    const key = `${flag}:${typeId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    slots.push([flag, typeId]);
  }
  return slots.sort((a, b) => a[0] - b[0] || a[1] - b[1]).flat();
}

function entryOf(rows: Map<number, KillIndexEntry>, id: number): KillIndexEntry {
  let entry = rows.get(id);
  if (!entry) rows.set(id, (entry = { losses: [], kills: [] }));
  return entry;
}

function shipsById(pilots: readonly Record<string, unknown>[], field: string) {
  const byId = new Map<number, Map<number, number>>();
  for (const pilot of pilots) {
    const id = idOf(pilot[field]);
    if (id === 0) continue;
    const ships = byId.get(id) ?? new Map<number, number>();
    const ship = idOf(pilot.ship_type_id);
    byId.set(id, ships.set(ship, (ships.get(ship) ?? 0) + 1));
  }
  return byId;
}

export function indexKillmail(
  killmail: unknown,
  rows: KillIndexRows,
  kinds: readonly KillIndexKind[]
): boolean {
  if (!isPlainRecord(killmail) || !isPlainRecord(killmail.victim)) return false;
  const { killmail_id: killmailId, solar_system_id: systemId, victim, attackers } = killmail;
  const time =
    typeof killmail.killmail_time === 'string' ? Date.parse(killmail.killmail_time) : NaN;
  if (!isId(killmailId) || !isId(systemId) || !Number.isFinite(time)) return false;
  const minute = Math.floor(time / MINUTE_MS);
  const ship = idOf(victim.ship_type_id);
  const victimCorporation = idOf(victim.corporation_id);
  const victimAlliance = idOf(victim.alliance_id);
  const pilots = (Array.isArray(attackers) ? attackers : [])
    .filter(isPlainRecord)
    .filter((attacker) => isId(attacker.character_id));

  const loss: LossRow = [
    killmailId,
    minute,
    systemId,
    ship,
    pilots.length,
    fitOf(victim.items),
    idOf(victim.character_id),
    victimCorporation,
    victimAlliance,
  ];
  for (const kind of kinds) {
    const field = ID_FIELD[kind];
    const victimId = idOf(victim[field]);
    if (victimId !== 0) entryOf(rows[kind], victimId).losses.push(loss);
    for (const [id, ships] of shipsById(pilots, field)) {
      const kill: KillRow = [
        killmailId,
        minute,
        systemId,
        ship,
        victimCorporation,
        victimAlliance,
        pilots.length,
        [...ships].flat(),
      ];
      entryOf(rows[kind], id).kills.push(kill);
    }
  }
  return true;
}

function mergeRows<Row extends LossRow | KillRow>(
  held: readonly Row[],
  added: readonly Row[],
  fromMinute: number
): Row[] {
  const byId = new Map([...held, ...added].map((row) => [row[0], row]));
  return [...byId.values()].filter((row) => row[1] >= fromMinute).sort((a, b) => b[0] - a[0]);
}

export function mergeEntries(
  held: Record<string, KillIndexEntry>,
  added: ReadonlyMap<number, KillIndexEntry>,
  from: string
): Record<string, KillIndexEntry> {
  const fromMinute = Date.parse(`${from}T00:00:00Z`) / MINUTE_MS;
  const ids = new Set([...Object.keys(held), ...[...added.keys()].map(String)]);
  const merged: Record<string, KillIndexEntry> = {};
  for (const id of ids) {
    const fresh = added.get(Number(id));
    const losses = mergeRows(held[id]?.losses ?? [], fresh?.losses ?? [], fromMinute);
    const kills = mergeRows(held[id]?.kills ?? [], fresh?.kills ?? [], fromMinute);
    if (losses.length > 0 || kills.length > 0) merged[id] = { losses, kills };
  }
  return merged;
}

export function summarizeEntries(
  entries: Readonly<Record<string, KillIndexEntry>>,
  from: string
): Record<string, KillSummaryEntry> {
  const fromMinute = Date.parse(`${from}T00:00:00Z`) / MINUTE_MS;
  const summaries: Record<string, KillSummaryEntry> = {};
  for (const [id, { kills, losses }] of Object.entries(entries)) {
    const groups = new Map<string, number[]>();
    for (const [, minute, systemId, , , , attackers, [ship]] of kills) {
      if (minute < fromMinute) continue;
      const group = [
        Math.floor(minute / MINUTES_PER_DAY),
        systemId,
        ship,
        Math.min(attackers, KILL_SUMMARY_MAX_ATTACKERS),
      ];
      const held = groups.get(group.join());
      if (held) held[group.length] += 1;
      else groups.set(group.join(), [...group, 1]);
    }
    const lossDays = losses
      .filter(([, minute]) => minute >= fromMinute)
      .map(([, minute]) => Math.floor(minute / MINUTES_PER_DAY));
    if (groups.size > 0 || lossDays.length > 0) {
      summaries[id] = [[...groups.values()].flat(), lossDays];
    }
  }
  return summaries;
}
