import { MIN_RECIPIENT_SEARCH_LENGTH } from '@/features/character/mailRecipientSearch';
import { abortableSleep } from '@/lib/abortableSleep';
import { LOOKUP_DEBOUNCE_MS } from '@/lib/useDebouncedValue';
import type { PublicInfoKind } from '@/stores/publicInfoModal';
import { GROUP_LIMIT, type PaletteProvider } from './types';

export interface EntityHit {
  readonly kind: PublicInfoKind;
  readonly id: number;
  readonly name: string;
}

export interface EntitiesProviderOptions {
  readonly search: (query: string, signal: AbortSignal) => Promise<readonly EntityHit[]>;
  readonly shownElsewhere: (hit: EntityHit, query: string) => boolean;
  readonly openPilot: (characterId: number) => void;
  readonly openInfo: (kind: PublicInfoKind, id: number) => void;
  readonly describe: (kind: PublicInfoKind) => string;
  readonly pilotLabel: string;
  readonly infoLabel: string;
  readonly debounceMs?: number;
}

const ENTITY_NAME = /^[\p{L}\p{N} '.\-&!]{3,50}$/u;

export function createEntitiesProvider({
  search,
  shownElsewhere,
  openPilot,
  openInfo,
  describe,
  pilotLabel,
  infoLabel,
  debounceMs = LOOKUP_DEBOUNCE_MS,
}: EntitiesProviderOptions): PaletteProvider {
  const lookup = async (query: string, signal: AbortSignal) => {
    if (!(await abortableSleep(debounceMs, signal))) return [];
    const hits = await search(query, signal);
    return hits
      .filter((hit) => !shownElsewhere(hit, query))
      .slice(0, GROUP_LIMIT)
      .map((hit) => {
        const info = { id: 'info', label: infoLabel, run: () => openInfo(hit.kind, hit.id) };
        const pilot = { id: 'pilot', label: pilotLabel, run: () => openPilot(hit.id) };
        const [primary, ...actions] = hit.kind === 'character' ? [pilot, info] : [info];
        return {
          id: `${hit.kind}:${hit.id}`,
          label: hit.name,
          sublabel: describe(hit.kind),
          run: primary!.run,
          primary: { id: primary!.id, label: primary!.label },
          actions,
        };
      });
  };
  return {
    id: 'entities',
    labelKey: 'commandPalette.groups.entities',
    order: 9,
    late: true,
    minQueryLength: MIN_RECIPIENT_SEARCH_LENGTH,
    search: (query, signal) => (ENTITY_NAME.test(query) ? lookup(query, signal) : []),
  };
}
