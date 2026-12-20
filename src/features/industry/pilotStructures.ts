import { db } from '@/db';
import { pilotBuildStructureIds } from '@/engine/industry/pilotBuildStructures';
import { readCachedRows } from '@/esi/cache';
import type { CorporationStructure, IndustryJob } from '@/esi/endpoints';
import { loadStructureInfo } from '@/features/character/structures';
import { loadCorporationStructures } from '@/features/corp/boardData';
import { accountCorpReaders } from '@/features/corp/corpReadAccess';
import { KEYS as JOB_KEYS } from './jobs';

export interface PilotStructure {
  structureId: number;
  name: string;
  typeId: number | undefined;
}

async function readOwnJobs(): Promise<(IndustryJob & { characterId: number })[]> {
  const ids = (await db.characters.toArray()).map((character) => character.characterId);
  const [history, open] = await Promise.all([
    db.industryJobHistory.bulkGet(ids),
    readCachedRows<IndustryJob[]>(ids, JOB_KEYS.jobs),
  ]);
  return ids.flatMap((characterId, i) =>
    [...(history[i]?.jobs ?? []), ...(open.get(characterId)?.data ?? [])].map((job) => ({
      ...job,
      characterId,
    }))
  );
}

async function loadCorpStructures(): Promise<CorporationStructure[]> {
  const readers = await accountCorpReaders('canReadStructures');
  const results = await Promise.all(
    [...readers].map(([corporationId, reader]) => loadCorporationStructures(reader, corporationId))
  );
  return results.flatMap((result) => result.cached?.data ?? []);
}

export async function loadPilotStructures(): Promise<Map<number, PilotStructure>> {
  const [jobs, corpStructures] = await Promise.all([
    readOwnJobs().catch(() => []),
    loadCorpStructures().catch(() => []),
  ]);
  const corpById = new Map(corpStructures.map((s) => [s.structure_id, s]));
  const builderOf = new Map(jobs.map((job) => [job.facility_id, job.characterId]));
  const resolved = await Promise.all(
    pilotBuildStructureIds(jobs, corpStructures, Date.now()).map(async (structureId) => {
      const own = corpById.get(structureId);
      const builder = builderOf.get(structureId);
      const info =
        own?.name === undefined && builder !== undefined
          ? await loadStructureInfo(builder, structureId).catch(() => null)
          : null;
      const systemId = own?.system_id ?? info?.solar_system_id;
      const name = own?.name ?? info?.name;
      return systemId === undefined || name === undefined
        ? null
        : { systemId, structureId, name, typeId: own?.type_id ?? info?.type_id };
    })
  );
  const bySystem = new Map<number, PilotStructure>();
  for (const found of resolved) {
    if (!found || bySystem.has(found.systemId)) continue;
    const { systemId, ...structure } = found;
    bySystem.set(systemId, structure);
  }
  return bySystem;
}
