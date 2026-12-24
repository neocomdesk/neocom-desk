import { DAY_HOURS } from '@/engine/activityHours';
import { isPodTypeId } from '@/engine/podTypes';
import { MINUTE_MS } from '@/lib/age';
import type { KillIndexEntry, LossRow } from '../../../functions/src/killIndexKeys';
import { commonFit, type TypeTest } from '../../../functions/src/lossFits';

export const SAME_FIGHT_MINUTES = 30;
export const MIN_CORPMATES_ALIKE = 2;

export interface LikelyFit {
  killmailId: number;
  alike: number;
  of: number;
  source: 'own' | 'corpmates' | 'group';
}

export interface ShipUse {
  shipTypeId: number;
  kills: number;
  losses: number;
}

function likelyFit(
  losses: readonly LossRow[],
  isModule: TypeTest,
  source: LikelyFit['source']
): LikelyFit | null {
  const fit = commonFit(losses, isModule);
  return fit && { killmailId: fit.killmailId, alike: fit.alike, of: fit.of, source };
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
  isModule: TypeTest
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
  isModule: TypeTest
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
