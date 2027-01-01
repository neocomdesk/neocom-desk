import type { StructurePlace } from '@/engine/market/structureCandidates';
import { createLocalSetting } from '@/lib/useLocalSetting';

export const ADDED_STRUCTURES_KEY = 'marketAddedStructures';

function isStructurePlace(raw: unknown): raw is StructurePlace {
  if (typeof raw !== 'object' || raw === null) return false;
  const row = raw as Record<string, unknown>;
  return (
    Number.isSafeInteger(row.id) &&
    Number.isSafeInteger(row.systemId) &&
    typeof row.name === 'string'
  );
}

export const useAddedStructures = createLocalSetting<readonly StructurePlace[]>({
  key: ADDED_STRUCTURES_KEY,
  defaultValue: [],
  parse: (raw) => (Array.isArray(raw) ? raw.filter(isStructurePlace) : null),
  internal: true,
});
