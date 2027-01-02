import { acrossCharactersKey } from '@/engine/occurrenceKey';
import type { ProjectionRow } from '@/engine/projection';
import { mapWithConcurrencyLimit, ESI_FANOUT_CONCURRENCY } from '@/lib/concurrency';
import { hasEventScope, type NotificationEventId } from './events';
import {
  EVE_ALLOWED_TYPES,
  enabledEveTypesForBrowser,
  isEventEnabledFor,
  type EventEnabledMap,
} from './eventSelection';
import type { CharacterRef, PollDependencies } from './foregroundPoller';
import { POLL_DOMAINS, type PollDomain } from './pollDomains';
import type { PollerState } from './pollerState';
import { useSeenEveTypesStore } from './seenEveTypes';
import { serverRegistrationsByCharacter } from './serverEvents';

export type ProjectionRebuildDependencies = Pick<
  PollDependencies,
  | 'now'
  | 'characters'
  | 'grantedScopes'
  | 'domainState'
  | 'masterEnabled'
  | 'browserChannelEnabled'
  | 'pathsOff'
  | 'eventPrefsFor'
  | 'eveTypePrefsFor'
  | 'permission'
  | 'uploadProjection'
  | 'serverInputsFor'
  | 'discordDmEventsFor'
  | 'uploadDiscordDm'
>;

const NO_EVENTS: ReadonlySet<NotificationEventId> = new Set();
const PROJECTING_DOMAINS = POLL_DOMAINS.filter((domain) => domain.projection);

function mayProject(
  eventId: NotificationEventId,
  scopes: ReadonlySet<string>,
  eventPrefs: EventEnabledMap
): boolean {
  return hasEventScope(eventId, scopes) && isEventEnabledFor(eventPrefs, eventId, 'browser');
}

export async function enabledEveTypesByCharacter(
  deps: Pick<
    ProjectionRebuildDependencies,
    | 'characters'
    | 'grantedScopes'
    | 'eveTypePrefsFor'
    | 'masterEnabled'
    | 'browserChannelEnabled'
    | 'permission'
    | 'pathsOff'
  >
): Promise<Map<number, string[]>> {
  const [masterEnabled, browserAllowed, characters] = await Promise.all([
    deps.masterEnabled(),
    deps.browserChannelEnabled(),
    deps.characters(),
  ]);
  const loginOff = (await deps.pathsOff?.())?.has('login') ?? false;
  const browserEnabled = masterEnabled && browserAllowed && deps.permission() === 'granted';
  const seenStore = useSeenEveTypesStore.getState();
  await seenStore.hydrate();
  const seen = useSeenEveTypesStore.getState().value;

  const byCharacter = new Map<number, string[]>();
  await mapWithConcurrencyLimit(characters, ESI_FANOUT_CONCURRENCY, async (character) => {
    byCharacter.set(character.characterId, []);
    if (!browserEnabled || loginOff) return;
    const [scopes, typePrefs] = await Promise.all([
      deps.grantedScopes(character.characterId),
      deps.eveTypePrefsFor(character.characterId),
    ]);
    if (!hasEventScope('eveNotification', scopes)) return;
    byCharacter.set(
      character.characterId,
      enabledEveTypesForBrowser(typePrefs, [
        ...EVE_ALLOWED_TYPES,
        ...(seen[String(character.characterId)] ?? []),
      ])
    );
  });
  return byCharacter;
}

function keepOneRowPerSharedEvent(
  rowsByCharacter: ReadonlyMap<number, ProjectionRow[]>
): Map<number, ProjectionRow[]> {
  const seen = new Set<string>();
  return new Map(
    [...rowsByCharacter]
      .sort(([a], [b]) => a - b)
      .map(([characterId, rows]) => [
        characterId,
        rows.filter((row) => {
          const shared = acrossCharactersKey(row.eventId, row.characterId, row.occurrenceKey);
          if (shared === undefined) return true;
          if (seen.has(shared)) return false;
          seen.add(shared);
          return true;
        }),
      ])
  );
}

let queue: Promise<unknown> = Promise.resolve();

export function rebuildProjection(
  deps: ProjectionRebuildDependencies,
  baselines?: ReadonlyMap<PollDomain, PollerState<unknown>>
): Promise<void> {
  const run = queue.then(() => rebuildOnce(deps, baselines));
  queue = run.catch(() => {});
  return run;
}

async function rebuildOnce(
  deps: ProjectionRebuildDependencies,
  baselines: ReadonlyMap<PollDomain, PollerState<unknown>> | undefined
): Promise<void> {
  const [masterEnabled, browserAllowed, characters] = await Promise.all([
    deps.masterEnabled(),
    deps.browserChannelEnabled(),
    deps.characters(),
  ]);
  const browserEnabled = masterEnabled && browserAllowed && deps.permission() === 'granted';

  const domainBaselines = await Promise.all(
    PROJECTING_DOMAINS.map(
      async (domain) =>
        [domain, baselines ? baselines.get(domain) : await deps.domainState(domain).prev()] as const
    )
  );
  const timedOff = (await deps.pathsOff?.())?.has('timed') ?? false;
  const nowMs = deps.now();

  async function rowsWhere(
    among: readonly CharacterRef[],
    allowedFor: (characterId: number) => Promise<(eventId: NotificationEventId) => boolean>
  ): Promise<Map<number, ProjectionRow[]>> {
    const rowsByCharacter = new Map<number, ProjectionRow[]>();
    await mapWithConcurrencyLimit(among, ESI_FANOUT_CONCURRENCY, async (character) => {
      const rows: ProjectionRow[] = [];
      rowsByCharacter.set(character.characterId, rows);
      const allowed = await allowedFor(character.characterId);
      for (const [domain, baseline] of domainBaselines) {
        const snapshot = baseline?.[character.characterId];
        if (snapshot === undefined || !domain.eventIds.some(allowed)) continue;
        const domainRows = await domain.projection!(
          character.characterId,
          character.name,
          snapshot,
          nowMs
        );
        rows.push(...domainRows.filter((row) => allowed(row.eventId)));
      }
    });
    return keepOneRowPerSharedEvent(rowsByCharacter);
  }

  const dmEvents = (characterId: number) => deps.discordDmEventsFor?.(characterId) ?? NO_EVENTS;
  const dmRows = await rowsWhere(
    characters.filter((c) => dmEvents(c.characterId).size > 0),
    async (characterId) => {
      const scopes = await deps.grantedScopes(characterId);
      return (eventId) => dmEvents(characterId).has(eventId) && hasEventScope(eventId, scopes);
    }
  );
  if (dmRows.size > 0) await deps.uploadDiscordDm?.(dmRows);

  const rowsByCharacter = await rowsWhere(characters, async (characterId) => {
    if (!browserEnabled || timedOff) return () => false;
    const [scopes, eventPrefs] = await Promise.all([
      deps.grantedScopes(characterId),
      deps.eventPrefsFor(characterId),
    ]);
    return (eventId) => mayProject(eventId, scopes, eventPrefs);
  });

  await deps.uploadProjection(
    rowsByCharacter,
    await enabledEveTypesByCharacter(deps),
    await serverRegistrationsByCharacter(deps)
  );
}
