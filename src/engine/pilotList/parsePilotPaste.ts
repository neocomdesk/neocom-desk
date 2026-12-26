import { parseLocalizedNumber } from '@/engine/numbers/parseLocalizedNumber';
import { KM_PER_AU } from './formatDistanceKm';

export const MAX_LIST_PILOTS = 40;

export const MAX_DAILY_PILOTS = 200;

export const MAX_LOCAL_NAMES = 2000;

const MAX_NAME_LENGTH = 37;
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} '.-]*$/u;
const DSCAN_LINE = /^(\d+)\t/;

export function isPilotName(text: string): boolean {
  return text.length <= MAX_NAME_LENGTH && NAME_PATTERN.test(text);
}

export interface DscanRow {
  typeId: number;
  name: string;
  typeName: string;
  distanceKm: number | null;
  unreadable?: true;
}

const DISTANCE = /^(\d[\d.,'\s]*?)\s*(km|m|au|ae|ua|км|м|а\.\s?е\.|公里|米)$/i;

const AU_UNITS = new Set(['au', 'ae', 'ua']);
const METRE_UNITS = new Set(['m', 'м', '米']);

export function parseDscanDistance(text: string | undefined): number | null {
  const match = DISTANCE.exec((text ?? '').trim());
  if (match === null) return null;
  const value = parseLocalizedNumber(match[1]);
  if (value === null) return null;
  const unit = match[2].toLowerCase();
  if (AU_UNITS.has(unit) || unit.startsWith('а')) return value * KM_PER_AU;
  return METRE_UNITS.has(unit) ? value / 1000 : value;
}

const NO_DISTANCE = new Set(['', '-']);

function parseDscanRow(line: string): DscanRow {
  const [id, name = '', typeName = '', distance = ''] = line.split('\t');
  const distanceKm = parseDscanDistance(distance);
  return {
    typeId: Number(id),
    name: name.trim(),
    typeName: typeName.trim(),
    distanceKm,
    ...(distanceKm === null && !NO_DISTANCE.has(distance.trim()) && { unreadable: true }),
  };
}

export interface LocalPaste {
  kind: 'local';
  names: string[];
  overflow: number;
}

export interface DscanPaste {
  kind: 'dscan';
  typeIds: number[];
  rows: DscanRow[];
  text: string;
}

export type PilotPaste = LocalPaste | DscanPaste;

function dscanPasteOf(lines: readonly string[]): DscanPaste {
  const rows = lines.map(parseDscanRow);
  return {
    kind: 'dscan',
    typeIds: rows.map((row) => row.typeId),
    rows,
    text: lines.join('\n'),
  };
}

export function readDscanText(text: string): DscanPaste | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  return lines.length > 0 && lines.every((line) => DSCAN_LINE.test(line))
    ? dscanPasteOf(lines)
    : null;
}

export function classifyPilotPaste(text: string): PilotPaste | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (lines.length < 2) return null;

  if (lines.every((line) => DSCAN_LINE.test(line))) return dscanPasteOf(lines);

  if (!lines.every(isPilotName)) {
    return null;
  }
  const seen = new Set<string>();
  const names: string[] = [];
  for (const line of lines) {
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(line);
  }
  if (names.length < 2) return null;
  return {
    kind: 'local',
    names: names.slice(0, MAX_LOCAL_NAMES),
    overflow: Math.max(0, names.length - MAX_LOCAL_NAMES),
  };
}
