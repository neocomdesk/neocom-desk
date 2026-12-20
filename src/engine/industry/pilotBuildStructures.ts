import { SERVICE_KINDS, type ServiceJob } from '@/engine/corp/structureServices';
import { UPWELL_STRUCTURE_ID_FLOOR } from '@/esi/locationIds';
import { DAY_MS } from '@/lib/age';
import { INDUSTRY_ACTIVITY } from './types';

export const BUILD_JOB_WINDOW_DAYS = 90;

const NOT_STANDING: ReadonlySet<string> = new Set([
  'anchoring',
  'anchor_vulnerable',
  'deploy_vulnerable',
  'fitting_invulnerable',
  'onlining_vulnerable',
  'unanchored',
]);

export interface CorpBuildStructure {
  structure_id: number;
  state?: string;
  services?: readonly { name: string; state: string }[];
}

function canManufacture({ state, services }: CorpBuildStructure): boolean {
  if (state !== undefined && NOT_STANDING.has(state)) return false;
  return (services ?? []).some(
    (service) =>
      service.state === 'online' &&
      SERVICE_KINDS[service.name]?.activities.includes(INDUSTRY_ACTIVITY.manufacturing)
  );
}

export function pilotBuildStructureIds(
  jobs: readonly ServiceJob[],
  corpStructures: readonly CorpBuildStructure[],
  nowMs: number
): number[] {
  const since = nowMs - BUILD_JOB_WINDOW_DAYS * DAY_MS;
  const corpKnown = new Set(corpStructures.map((structure) => structure.structure_id));
  const ids = corpStructures.filter(canManufacture).map((structure) => structure.structure_id);
  for (const job of jobs) {
    if (
      job.activity_id === INDUSTRY_ACTIVITY.manufacturing &&
      job.facility_id >= UPWELL_STRUCTURE_ID_FLOOR &&
      !corpKnown.has(job.facility_id) &&
      Date.parse(job.end_date) >= since
    ) {
      ids.push(job.facility_id);
    }
  }
  return [...new Set(ids)];
}
