import { maxJobSlots, runningJobCountsByCategory } from '@/engine/industry/jobSlots';
import { INDUSTRY_ACTIVITY } from '@/engine/industry/types';
import type { IndustryJob } from '@/esi/endpoints';
import { toJobSlotJobs } from '@/features/character/jobSlotSkills';
import { idSetKey } from '@/lib/idSetKey';
import { loadDailySales } from '../dailySales';
import { loadCharacterIndustryJobs } from '../jobs';
import type { OpportunityRow } from '../opportunities';
import { loadJobSlotSkills } from '../planJobSlots';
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
      const loaded = await Promise.all([
        loadCharacterIndustryJobs(characterId),
        loadJobSlotSkills(characterId, nowMs),
      ]).catch(() => null);
      const [jobs, skills] = loaded ?? [null, null];
      if (!jobs || jobs.needsReauth || !jobs.cached || !skills) {
        data.unreadable.push(characterId);
        return;
      }
      const running = jobs.cached.data.filter(
        (job) => job.activity_id === INDUSTRY_ACTIVITY.reaction && Date.parse(job.end_date) > nowMs
      );
      const busy = runningJobCountsByCategory(toJobSlotJobs(running), nowMs).reaction;
      data.freeSlots.set(characterId, Math.max(0, maxJobSlots(skills).reaction - busy));
      data.runningJobs.set(characterId, running);
    }),
    ...salesKeys.map(async (key) => {
      const [regionId, typeId] = key.split(':').map(Number);
      data.dailyUnits.set(key, await loadDailySales(regionId, typeId).catch(() => null));
    }),
  ]);
  return data;
}
