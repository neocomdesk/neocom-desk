import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import type { ReachPath } from './reachPaths';
import { withReachPath } from './reachPaths';
import {
  enabledEveTypesByCharacter,
  rebuildProjection,
  type ProjectionRebuildDependencies,
} from './projectionRebuild';
import { serverRegistrationsByCharacter } from './serverEvents';
import { useSeenEveTypesStore } from './seenEveTypes';

const NOW = 1_000_000;
const SCOPES = [
  'esi-calendar.read_calendar_events.v1',
  'esi-characters.read_notifications.v1',
  'esi-mail.read_mail.v1',
];

function deps(off: ReachPath[]) {
  const uploadProjection = vi.fn<ProjectionRebuildDependencies['uploadProjection']>(async () => {});
  const built: ProjectionRebuildDependencies = {
    now: () => NOW,
    characters: async () => [{ characterId: 1, name: 'Test Pilot' }],
    grantedScopes: async () => new Set(SCOPES),
    domainState: (domain) => ({
      prev: async () =>
        domain.id === 'calendar'
          ? { 1: { entries: [{ calendarEventId: 5, startMs: NOW + 1000 }], nowMs: NOW } }
          : {},
      save: async () => {},
    }),
    masterEnabled: async () => true,
    browserChannelEnabled: async () => true,
    pathsOff: async () => new Set(off),
    eventPrefsFor: async () => ({
      calendarEventStarting: true,
      newMail: true,
      priceAlertTriggered: true,
    }),
    eveTypePrefsFor: async () => ({}),
    permission: () => 'granted',
    uploadProjection,
  };
  return { built, uploadProjection };
}

async function delivered(off: ReachPath[]) {
  const { built, uploadProjection } = deps(off);
  await rebuildProjection(built);
  const server = (await serverRegistrationsByCharacter(built)).get(1)?.serverEvents ?? [];
  return {
    timed: (uploadProjection.mock.calls[0][0].get(1) ?? []).length > 0,
    eveTypes: ((await enabledEveTypesByCharacter(built)).get(1) ?? []).length > 0,
    mail: server.includes('newMail'),
    price: server.includes('priceAlertTriggered'),
  };
}

beforeEach(async () => {
  await db.settings.clear();
  useSeenEveTypesStore.setState({ value: {}, hydrated: true });
});

describe('reach paths', () => {
  it.each([
    [[], { timed: true, eveTypes: true, mail: true, price: true }],
    [['timed'], { timed: false, eveTypes: true, mail: true, price: true }],
    [['login'], { timed: true, eveTypes: false, mail: false, price: true }],
    [['server'], { timed: true, eveTypes: true, mail: true, price: false }],
  ] as const)('with %j off, only that path stops', async (off, expected) => {
    expect(await delivered([...off])).toEqual(expected);
  });

  it('adds and removes one path at a time', () => {
    expect(withReachPath(undefined, 'login', false)).toEqual(['login']);
    expect(withReachPath(['login', 'timed'], 'login', true)).toEqual(['timed']);
  });
});
