import { isId, isRecord } from '@/engine/guards';
import type { StructurePlace } from '@/engine/market/structureCandidates';
import { createLocalSetting } from '@/lib/useLocalSetting';

export const ADDED_STRUCTURES_KEY = 'marketAddedStructures';

function isStructurePlace(raw: unknown): raw is StructurePlace {
  return isRecord(raw) && isId(raw.id) && isId(raw.systemId) && typeof raw.name === 'string';
}

export const useAddedStructures = createLocalSetting<readonly StructurePlace[]>({
  key: ADDED_STRUCTURES_KEY,
  defaultValue: [],
  parse: (raw) => (Array.isArray(raw) ? raw.filter(isStructurePlace) : null),
  internal: true,
});
