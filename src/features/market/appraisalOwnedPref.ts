import type { EsiEndpointId } from '@/esi/registry';
import { createLocalSetting } from '@/lib/useLocalSetting';

export interface AppraisalOwnedPref {
  enabled: boolean | null;
  includeShips: boolean;
  systems: 'all' | readonly number[] | null;
  stationId: number | null;
}

export const DEFAULT_APPRAISAL_OWNED_PREF: AppraisalOwnedPref = {
  enabled: null,
  includeShips: false,
  systems: null,
  stationId: null,
};

export const OWNED_MODES = ['spare', 'ships', 'hide'] as const;

export type OwnedMode = (typeof OWNED_MODES)[number];

export function ownedModeOf(pref: AppraisalOwnedPref): OwnedMode {
  if (pref.enabled === false) return 'hide';
  return pref.includeShips ? 'ships' : 'spare';
}

export function withOwnedMode(pref: AppraisalOwnedPref, mode: OwnedMode): AppraisalOwnedPref {
  return mode === 'hide'
    ? { ...pref, enabled: false }
    : { ...pref, enabled: true, includeShips: mode === 'ships' };
}

function parseSystems(systems: unknown, everywhere: unknown): AppraisalOwnedPref['systems'] {
  if (systems === 'all') return 'all';
  if (Array.isArray(systems)) return systems.filter((id): id is number => Number.isFinite(id));
  return everywhere === true ? 'all' : null;
}

export function parseAppraisalOwnedPref(raw: unknown): AppraisalOwnedPref | null {
  if (raw === null || typeof raw !== 'object') return null;
  const { enabled, includeShips, systems, stationId, everywhere } = raw as Record<string, unknown>;
  if (enabled !== undefined && typeof enabled !== 'boolean' && enabled !== null) return null;
  return {
    enabled: enabled ?? null,
    includeShips: includeShips === true,
    systems: parseSystems(systems, everywhere),
    stationId: typeof stationId === 'number' && Number.isFinite(stationId) ? stationId : null,
  };
}

export const useAppraisalOwnedPref = createLocalSetting<AppraisalOwnedPref>({
  key: 'appraisalMinusOwned',
  defaultValue: DEFAULT_APPRAISAL_OWNED_PREF,
  parse: parseAppraisalOwnedPref,
});

export const ASSETS_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterAssets'];
