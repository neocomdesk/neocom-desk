import type { EsiNotification } from './eveNotificationSelection.js';
import { cleanName, stamp } from './discordFormat.js';
import { HOUR_MS } from './timeConstants.js';

export const STRUCTURE_ALERT_KINDS = {
  StructureUnderAttack: 'attack',
  StructureFuelAlert: 'fuelLow',
  StructureServicesOffline: 'fuelOut',
  StructureWentLowPower: 'lowPower',
  StructureLostShields: 'shieldsDown',
  StructureLostArmor: 'armorDown',
} as const;

export type StructureAlertKind = (typeof STRUCTURE_ALERT_KINDS)[keyof typeof STRUCTURE_ALERT_KINDS];

export const REMINDER_LEAD_MS = HOUR_MS;
const TICKS_PER_MS = 10_000;
const MAX_TIMER_MS = 14 * 24 * HOUR_MS;

export interface StructureAlert {
  kind: StructureAlertKind;
  structureId: number;
  structureTypeId: number | null;
  systemId: number | null;
  atMs: number;
  shield: number | null;
  armor: number | null;
  hull: number | null;
  timerEndMs: number | null;
}

const field = (text: string, key: string): RegExpExecArray | null =>
  new RegExp(`^${key}:\\s*(?:&\\w+\\s+)?(-?[\\d.]+)\\s*$`, 'm').exec(text);

const idField = (text: string, key: string): number | null => {
  const match = field(text, key);
  const value = match ? Number(match[1]) : NaN;
  return Number.isInteger(value) && value > 0 ? value : null;
};

const percentField = (text: string, key: string): number | null => {
  const match = field(text, key);
  const value = match ? Number(match[1]) : NaN;
  return Number.isFinite(value) ? Math.round(Math.min(100, Math.max(0, value))) : null;
};

function showInfoTypeId(text: string): number | null {
  const match = /^structureShowInfoData:\s*\n-\s*showinfo\s*\n-\s*(\d+)/m.exec(text);
  return match ? Number(match[1]) : null;
}

export function parseStructureAlert(n: EsiNotification): StructureAlert | null {
  const kind = (STRUCTURE_ALERT_KINDS as Record<string, StructureAlertKind | undefined>)[n.type];
  if (!kind || typeof n.text !== 'string') return null;
  const atMs = Date.parse(n.timestamp);
  const structureId = idField(n.text, 'structureID');
  if (structureId === null || !Number.isFinite(atMs)) return null;
  const ticks = field(n.text, 'timeLeft');
  const timeLeftMs = ticks ? Number(ticks[1]) / TICKS_PER_MS : NaN;
  const hasTimer =
    (kind === 'shieldsDown' || kind === 'armorDown') &&
    Number.isFinite(timeLeftMs) &&
    timeLeftMs > 0 &&
    timeLeftMs <= MAX_TIMER_MS;
  return {
    kind,
    structureId,
    structureTypeId: idField(n.text, 'structureTypeID') ?? showInfoTypeId(n.text),
    systemId: idField(n.text, 'solarsystemID'),
    atMs,
    shield: percentField(n.text, 'shieldPercentage'),
    armor: percentField(n.text, 'armorPercentage'),
    hull: percentField(n.text, 'hullPercentage'),
    timerEndMs: hasTimer ? Math.round(atMs + timeLeftMs) : null,
  };
}

export function newStructureAlerts(
  notifications: readonly EsiNotification[],
  highWaterId: number | null,
  enabledAt: number
): StructureAlert[] {
  if (highWaterId === null) return [];
  const out: StructureAlert[] = [];
  for (const n of notifications) {
    if (n.notification_id <= highWaterId) continue;
    const alert = parseStructureAlert(n);
    if (alert && alert.atMs > enabledAt) out.push(alert);
  }
  return out;
}

const ATTACK_BUCKET_MS = 10 * 60_000;

export const structureAlertKey = (alert: StructureAlert): string => {
  const when = alert.kind === 'attack' ? Math.floor(alert.atMs / ATTACK_BUCKET_MS) : alert.atMs;
  return `str-${alert.kind}-${alert.structureId}-${when}`;
};

const ALERT_KINDS: ReadonlySet<string> = new Set(Object.values(STRUCTURE_ALERT_KINDS));
const ALERT_KEY = /^str-([A-Za-z]+)-(\d+)-/;

export function parseStructureAlertKey(
  key: string
): { kind: StructureAlertKind; structureId: number } | null {
  const match = ALERT_KEY.exec(key);
  if (!match || !ALERT_KINDS.has(match[1]!)) return null;
  return { kind: match[1] as StructureAlertKind, structureId: Number(match[2]) };
}

export const timerId = (structureId: number, endMs: number): string => `${structureId}_${endMs}`;
export const timerKey = (structureId: number, endMs: number): string =>
  `timer-${timerId(structureId, endMs)}`;

export interface StructureNames {
  type: string;
  system: string;
}

const LABELS: Record<StructureAlertKind, string> = {
  attack: 'under attack',
  fuelLow: 'low on fuel',
  fuelOut: 'out of fuel, services offline',
  lowPower: 'in low power',
  shieldsDown: 'shields down, now reinforced',
  armorDown: 'armor down, now reinforced',
};

const where = (names: StructureNames): string =>
  `${cleanName(names.type) || 'Structure'} in ${cleanName(names.system) || 'space'}`;

export const structureLink = (appUrl: string): string => `${appUrl}/corp/structures`;

export function structureAlertMessage(
  alert: StructureAlert,
  names: StructureNames,
  appUrl: string
): string {
  const parts = [`${where(names)} is ${LABELS[alert.kind]}.`];
  if (alert.kind === 'attack' && alert.shield !== null && alert.armor !== null) {
    parts.push(`Shield ${alert.shield}%, armor ${alert.armor}%, hull ${alert.hull ?? 0}%.`);
  }
  if (alert.timerEndMs !== null) {
    parts.push(`Timer ends ${stamp(alert.timerEndMs, 'f')} (${stamp(alert.timerEndMs, 'R')}).`);
  }
  parts.push(structureLink(appUrl));
  return parts.join(' ');
}

export function timerReminderMessage(endMs: number, names: StructureNames, appUrl: string): string {
  return `Reminder: ${where(names)} comes out of reinforcement ${stamp(endMs, 'R')} (${stamp(endMs, 'f')}). ${structureLink(appUrl)}`;
}
