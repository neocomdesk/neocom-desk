import type { DeadlineSeverity } from '@/engine/character/severity';
import { spanProgress } from '@/engine/timeline';
import type { ColonyStorageFill } from '@/engine/pi/colonyPins';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { PLANET_TYPE_ID } from '@/features/pi/planetTypeIcons';
import { formatCountdown } from '@/lib/duration';
import type { Translate } from '@/lib/translate';
import type { ColonyProgramSpan } from '../../data/boardData';
import type { SmartItem, SmartModel, SmartSection } from './types';

const W = 'overview.widgets.planetary';
const S = `${W}.smart`;
const STORAGE_NEARLY_FULL = 0.9;

export interface SmartColony {
  key: string;
  planet: string;
  planetType: PlanetType | undefined;
  ownerId: number | undefined;
  ownerName: string | undefined;
  kind: 'running' | 'expired' | 'idle';
  expiryMs: number | null;
  severity: DeadlineSeverity;
  spans: readonly ColonyProgramSpan[] | undefined;
  storage: ColonyStorageFill | undefined;
  to: string;
}

function programLeft(colony: SmartColony, now: number): number | undefined {
  const span = colony.spans?.find((s) => s.endMs === colony.expiryMs);
  if (colony.kind !== 'running' || span?.startMs === undefined) return undefined;
  return 1 - spanProgress({ atMs: span.endMs, startMs: span.startMs }, now).fraction;
}

function colonyItem(t: Translate, colony: SmartColony, now: number, owners: boolean): SmartItem {
  const { storage } = colony;
  const fill = storage && storage.capacityM3 > 0 ? storage.usedM3 / storage.capacityM3 : null;
  const full = fill === null ? undefined : t(`${S}.full`, { percent: Math.round(fill * 100) });
  const nearlyFull = fill !== null && fill >= STORAGE_NEARLY_FULL;
  const owner = owners ? colony.ownerName : undefined;
  return {
    key: colony.key,
    picture: {
      kind: 'planet',
      typeId: colony.planetType && PLANET_TYPE_ID[colony.planetType],
      left: programLeft(colony, now),
      idle: colony.kind === 'idle',
    },
    name: colony.planet,
    detail: owner,
    facts: [
      owner,
      colony.planetType && t(`pi.planetType.${colony.planetType}`),
      nearlyFull ? undefined : full,
    ].filter((fact): fact is string => fact !== undefined),
    alert: nearlyFull ? full : undefined,
    value:
      colony.kind === 'expired'
        ? t(`${W}.state.stopped`)
        : colony.kind === 'idle' || colony.expiryMs === null
          ? t(`${W}.state.idle`)
          : formatCountdown(Math.max(0, colony.expiryMs - now) / 1000),
    tone: colony.severity,
    to: colony.to,
  };
}

export function planetarySmart(
  t: Translate,
  colonies: readonly SmartColony[],
  now: number,
  owners: boolean
): SmartModel | undefined {
  const items = colonies.map((colony) => colonyItem(t, colony, now, owners));
  const first = items[0];
  if (!first) return undefined;
  const running = colonies.flatMap((colony, i) => (colony.kind === 'running' ? [items[i]!] : []));
  const stopped = colonies.filter((colony) => colony.kind === 'expired').length;
  const upNext = running.find((item) => item !== first);
  const next =
    stopped > 1
      ? t(`${W}.stopped`, { count: stopped })
      : running.length === colonies.length
        ? t(`${S}.allRunning`, { count: running.length })
        : upNext &&
          t('overview.widgets.industry.next', { name: upNext.name, duration: upNext.value });
  const byOwner = new Map<number, SmartSection>();
  if (owners) {
    for (const colony of colonies) {
      if (colony.ownerId === undefined) continue;
      const group = byOwner.get(colony.ownerId) ?? {
        key: String(colony.ownerId),
        title: colony.ownerName,
        characterId: colony.ownerId,
        items: [],
      };
      group.items.push(colonyItem(t, colony, now, false));
      byOwner.set(colony.ownerId, group);
    }
  }
  return {
    layout: 'tiles',
    lead: {
      pictures: [first.picture!],
      name: first.name,
      state: first.value,
      tone: first.tone,
      detail: running[0] === first ? t(`${S}.first`) : undefined,
      next,
    },
    sections: [{ key: 'colonies', items }],
    ...(byOwner.size > 0 && { groups: [...byOwner.values()] }),
    legend: t(`${S}.legend`),
  };
}
