import { maxJobSlots } from '@/engine/industry/jobSlots';
import { INDUSTRY_ACTIVITY } from '@/engine/industry/types';
import type { IndustryJob } from '@/esi/endpoints';
import { idSetKey } from '@/lib/idSetKey';
import { loadDailySales } from '../dailySales';
import type { OpportunityRow } from '../opportunities';
import { loadCharacterJobSlots } from '../planJobSlots';
import { salesKey } from './reactionFormulas';

export interface ReactionMixData {
  freeSlots: Map<number, number>;
  runningJobs: Map<number, IndustryJob[]>;
  unreadable: number[];
  dailyUnits: Map<string, number | null>;
}

export function reactionMixDataKey(rows: readonly OpportunityRow[]): string {
  const characters = idSetKey(rows.map((row) => row.candidate.characterId));
  const sales = [...new Set(rows.map(salesKey))].sort().join(',');
  return `${characters}|${sales}`;
}

export async function loadReactionMixData(dataKey: string): Promise<ReactionMixData> {
  const [characterIds, salesKeys] = dataKey
    .split('|')
    .map((part) => part.split(',').filter(Boolean));
  const nowMs = Date.now();
  const data: ReactionMixData = {
    freeSlots: new Map(),
    runningJobs: new Map(),
    unreadable: [],
    dailyUnits: new Map(),
  };
  await Promise.all([
    ...characterIds.map(Number).map(async (characterId) => {
      const slots = await loadCharacterJobSlots(characterId, nowMs).catch(() => null);
      if (!slots) {
        data.unreadable.push(characterId);
        return;
      }
      const running = slots.jobs.filter(
        (job) => job.activity_id === INDUSTRY_ACTIVITY.reaction && Date.parse(job.end_date) > nowMs
      );
      data.freeSlots.set(
        characterId,
        Math.max(0, maxJobSlots(slots.skills).reaction - running.length)
      );
      data.runningJobs.set(characterId, running);
    }),
    ...salesKeys.map(async (key) => {
      const [regionId, typeId] = key.split(':').map(Number);
      data.dailyUnits.set(key, await loadDailySales(regionId, typeId).catch(() => null));
    }),
  ]);
  return data;
}
