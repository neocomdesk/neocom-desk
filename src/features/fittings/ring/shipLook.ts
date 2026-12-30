import type { SunPosition } from '@neocomdesk/eve-ship-hologram';
import { finiteOrNull, isRecord } from '@/engine/guards';
import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';

export interface ShipLook {
  sun: SunPosition | null;
  dirt: number | null;
}

export const UNCHANGED_LOOK: ShipLook = { sun: null, dirt: null };

const lookKey = (typeId: number) => `shipLook.${typeId}`;

const isChanged = ({ sun, dirt }: ShipLook) => sun !== null || dirt !== null;

function parsed(saved: string | null): unknown {
  try {
    return JSON.parse(saved ?? 'null');
  } catch {
    return null;
  }
}

function readSun(value: unknown): SunPosition | null {
  if (!isRecord(value)) return null;
  const direction = finiteOrNull(value.direction);
  const height = finiteOrNull(value.height);
  return direction === null || height === null ? null : { direction, height };
}

export function readShipLook(typeId: number): ShipLook {
  const saved = parsed(readLocal(lookKey(typeId)));
  if (!isRecord(saved)) return UNCHANGED_LOOK;
  return { sun: readSun(saved.sun), dirt: finiteOrNull(saved.dirt) };
}

export function saveShipLook(typeId: number, look: ShipLook): void {
  if (isChanged(look)) writeLocal(lookKey(typeId), JSON.stringify(look));
  else removeLocal(lookKey(typeId));
}

export const BEARINGS = { min: -179, max: 180 };

export function bearingOf(direction: number): number {
  const degrees = Math.round(direction) % 360;
  return degrees > 180 ? degrees - 360 : degrees;
}

export function bearingFrom(bearing: number): number {
  return (bearing + 360) % 360;
}

export function dirtWord(level: number, usual: number): 'cleaner' | 'usual' | 'dirtier' {
  if (level === usual) return 'usual';
  return level < usual ? 'cleaner' : 'dirtier';
}
