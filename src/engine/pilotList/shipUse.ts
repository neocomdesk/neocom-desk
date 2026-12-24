import { DAY_HOURS } from '@/engine/activityHours';
import { isPodTypeId } from '@/engine/podTypes';
import { MINUTE_MS } from '@/lib/age';
import type { KillIndexEntry, LossRow } from '../../../functions/src/killIndexKeys';

export const SAME_FIT_SHARE = 0.7;
export const SAME_FIGHT_MINUTES = 30;
export const MIN_CORPMATES_ALIKE = 2;
export const MAX_LOSSES_COMPARED = 300;

export interface LikelyFit {
  killmailId: number;
  alike: number;
  of: number;
  source: 'own' | 'corpmates';
}

export interface ShipUse {
  shipTypeId: number;
  kills: number;
  losses: number;
}

type IsModule = (typeId: number) => boolean;

interface FittedLoss {
  killmailId: number;
  modules: number[];
}

function modulesOf([, , , , , fit]: LossRow, isModule: IsModule): number[] {
  return fit.filter((typeId, i) => i % 2 === 1 && isModule(typeId));
}

function sameFit(a: readonly number[], b: readonly number[]): boolean {
  const left = new Map<number, number>();
  for (const typeId of a) left.set(typeId, (left.get(typeId) ?? 0) + 1);
  let shared = 0;
  for (const typeId of b) {
    const count = left.get(typeId) ?? 0;
    if (count === 0) continue;
    left.set(typeId, count - 1);
    shared += 1;
  }
  return shared / Math.max(a.length, b.length) >= SAME_FIT_SHARE;
}

function likelyFit(
  losses: readonly LossRow[],
  isModule: IsModule,
  source: LikelyFit['source']
): LikelyFit | null {
  const compared = [...losses].sort((a, b) => b[0] - a[0]).slice(0, MAX_LOSSES_COMPARED);
  const fitted: FittedLoss[] = compared
    .map((row) => ({ killmailId: row[0], modules: modulesOf(row, isModule) }))
    .filter(({ modules }) => modules.length > 0);
  let best: FittedLoss[] = [];
  for (const { modules } of fitted) {
    const alike = fitted.filter((other) => sameFit(modules, other.modules));
    if (alike.length > best.length) best = alike;
  }
  if (best.length === 0) return null;
  return { killmailId: best[0].killmailId, alike: best.length, of: compared.length, source };
}

const isShip = (typeId: number): boolean => typeId > 0 && !isPodTypeId(typeId);

export function shipsUsed(entry: KillIndexEntry): ShipUse[] {
  const ships = new Map<number, ShipUse>();
  const count = (shipTypeId: number, side: 'kills' | 'losses') => {
    if (!isShip(shipTypeId)) return;
    const ship = ships.get(shipTypeId) ?? { shipTypeId, kills: 0, losses: 0 };
    ship[side] += 1;
    ships.set(shipTypeId, ship);
  };
  for (const [, , , victimShip, , , , [ownShip]] of entry.kills) {
    if (!isPodTypeId(victimShip)) count(ownShip, 'kills');
  }
  for (const [, , , ownShip] of entry.losses) count(ownShip, 'losses');
  return [...ships.values()].sort(
    (a, b) => b.kills + b.losses - (a.kills + a.losses) || a.shipTypeId - b.shipTypeId
  );
}

export function ownFit(
  entry: KillIndexEntry,
  shipTypeId: number,
  isModule: IsModule
): LikelyFit | null {
  return likelyFit(
    entry.losses.filter((row) => row[3] === shipTypeId),
    isModule,
    'own'
  );
}

export function corpmatesFit(
  entry: KillIndexEntry,
  corporationLosses: readonly LossRow[],
  characterId: number,
  shipTypeId: number,
  isModule: IsModule
): LikelyFit | null {
  const flown = entry.kills.filter((kill) => kill[7][0] === shipTypeId);
  const beside = corporationLosses.filter(
    ([, minute, systemId, ship, , , victimId]) =>
      ship === shipTypeId &&
      victimId !== characterId &&
      flown.some(
        ([, killMinute, killSystem]) =>
          killSystem === systemId && Math.abs(killMinute - minute) <= SAME_FIGHT_MINUTES
      )
  );
  const fit = likelyFit(beside, isModule, 'corpmates');
  return fit !== null && fit.alike >= MIN_CORPMATES_ALIKE ? fit : null;
}

export function activeWeek(entry: KillIndexEntry): number[][] {
  const week = Array.from({ length: 7 }, () => new Array<number>(DAY_HOURS).fill(0));
  for (const [, minute, , victimShip] of [...entry.kills, ...entry.losses]) {
    if (isPodTypeId(victimShip)) continue;
    const at = new Date(minute * MINUTE_MS);
    week[at.getUTCDay()][at.getUTCHours()] += 1;
  }
  return week;
}
