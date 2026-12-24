import { DAY_HOURS } from '@/engine/activityHours';
import { isPodTypeId } from '@/engine/podTypes';
import { MINUTE_MS } from '@/lib/age';
import type { KillIndexEntry, LossRow } from '../../../functions/src/killIndexKeys';

export const SAME_FIT_SHARE = 0.7;
export const SAME_FIGHT_MINUTES = 30;
export const MIN_CORPMATES_ALIKE = 2;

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
  fit: LikelyFit | null;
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
  const fitted: FittedLoss[] = losses
    .map((row) => ({ killmailId: row[0], modules: modulesOf(row, isModule) }))
    .filter(({ modules }) => modules.length > 0)
    .sort((a, b) => b.killmailId - a.killmailId);
  let best: FittedLoss[] = [];
  for (const { modules } of fitted) {
    const alike = fitted.filter((other) => sameFit(modules, other.modules));
    if (alike.length > best.length) best = alike;
  }
  if (best.length === 0) return null;
  return { killmailId: best[0].killmailId, alike: best.length, of: fitted.length, source };
}

function lossesByShip(losses: readonly LossRow[]): Map<number, LossRow[]> {
  const byShip = new Map<number, LossRow[]>();
  for (const row of losses) byShip.set(row[3], [...(byShip.get(row[3]) ?? []), row]);
  return byShip;
}

const isShip = (typeId: number): boolean => typeId > 0 && !isPodTypeId(typeId);

export function shipsUsed(entry: KillIndexEntry, isModule: IsModule): ShipUse[] {
  const kills = new Map<number, number>();
  for (const {
    7: [shipTypeId],
  } of entry.kills) {
    kills.set(shipTypeId, (kills.get(shipTypeId) ?? 0) + 1);
  }
  const losses = lossesByShip(entry.losses);
  return [...new Set([...kills.keys(), ...losses.keys()])]
    .filter(isShip)
    .map((shipTypeId) => {
      const lost = losses.get(shipTypeId) ?? [];
      return {
        shipTypeId,
        kills: kills.get(shipTypeId) ?? 0,
        losses: lost.length,
        fit: likelyFit(lost, isModule, 'own'),
      };
    })
    .sort((a, b) => b.kills + b.losses - (a.kills + a.losses) || a.shipTypeId - b.shipTypeId);
}

export function corpmateFits(
  pilot: KillIndexEntry,
  corporationLosses: readonly LossRow[],
  characterId: number,
  isModule: IsModule
): Map<number, LikelyFit> {
  const beside = corporationLosses.filter(
    ([, minute, systemId, ship, , , victimId]) =>
      victimId !== characterId &&
      isShip(ship) &&
      pilot.kills.some(
        (kill) =>
          kill[7][0] === ship &&
          kill[2] === systemId &&
          Math.abs(kill[1] - minute) <= SAME_FIGHT_MINUTES
      )
  );
  const fits = new Map<number, LikelyFit>();
  for (const [ship, losses] of lossesByShip(beside)) {
    const fit = likelyFit(losses, isModule, 'corpmates');
    if (fit !== null && fit.alike >= MIN_CORPMATES_ALIKE) fits.set(ship, fit);
  }
  return fits;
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
