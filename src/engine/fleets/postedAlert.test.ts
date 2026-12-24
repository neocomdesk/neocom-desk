import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '../../lib/age';
import {
  diffFleetOpPosted,
  matchesChoice,
  postedByOthers,
  type FleetOpPostedChoice,
  type FleetPostedSnapshot,
  type PostedOp,
} from './postedAlert';
import { headerOf, type FleetOpRecord } from './sync';
import { opFixture } from './testOps';

const PULLED = 100 * MINUTE_MS;
const corp = { kind: 'corp' as const, id: '98000001', name: 'Corp' };

const posted = (patch: Partial<PostedOp> = {}): PostedOp => ({
  opId: 'new',
  title: 'Roam',
  type: 'combat',
  startsAt: 500 * MINUTE_MS,
  postedAt: PULLED + MINUTE_MS,
  wanted: true,
  ...patch,
});
const seen = (ops: PostedOp[], listedAt = PULLED): FleetPostedSnapshot => ({
  lists: [{ listedAt, ops }],
  nowMs: listedAt,
});
const later = (...ops: PostedOp[]) => seen(ops, PULLED + 5 * MINUTE_MS);

const shared = (patch: Partial<FleetOpRecord> = {}): FleetOpRecord => {
  const op = opFixture({ characterId: 9, bossId: 9, audience: corp, startsAt: PULLED, ...patch });
  return {
    ...op,
    server: {
      updatedAt: 1,
      headerStamp: 1,
      header: headerOf(op),
      signUps: [],
      waiting: [],
      lastReadAt: null,
    },
  };
};

describe('diffFleetOpPosted', () => {
  it('fires once for an op posted since the last download', () => {
    expect(diffFleetOpPosted(1, seen([]), later(posted()))).toEqual([
      {
        eventId: 'fleetOpPosted',
        characterId: 1,
        opId: 'new',
        title: 'Roam',
        type: 'combat',
        startsAt: 500 * MINUTE_MS,
        rank: 0,
      },
    ]);
    expect(diffFleetOpPosted(1, later(posted()), later(posted()))).toEqual([]);
  });

  it('says nothing on the first load', () => {
    expect(diffFleetOpPosted(1, undefined, later(posted()))).toEqual([]);
  });

  it('says nothing about older ops a pilot can see since joining a corp', () => {
    const old = posted({ postedAt: PULLED - 60 * MINUTE_MS });
    expect(diffFleetOpPosted(1, seen([]), later(old))).toEqual([]);
  });

  it('says nothing about an op whose posting time the server does not know', () => {
    expect(diffFleetOpPosted(1, seen([]), later(posted({ postedAt: null })))).toEqual([]);
  });

  it('puts the op that starts soonest first', () => {
    const late = posted({ opId: 'late', startsAt: 900 * MINUTE_MS });
    const fires = diffFleetOpPosted(1, seen([]), later(late, posted({ opId: 'soon' })));
    expect(fires.map(({ opId, rank }) => [opId, rank])).toEqual([
      ['soon', 0],
      ['late', 1],
    ]);
  });

  it('still fires for an op posted while the app was closed', () => {
    const next = seen([posted({ postedAt: PULLED + 600 * MINUTE_MS })], PULLED + 900 * MINUTE_MS);
    expect(diffFleetOpPosted(1, seen([]), next)).toHaveLength(1);
  });

  it('never bursts when the choice widens to ops already seen', () => {
    const before = later(posted({ wanted: false }));
    expect(diffFleetOpPosted(1, seen([]), before)).toEqual([]);
    expect(diffFleetOpPosted(1, before, later(posted({ wanted: true })))).toEqual([]);
  });
});

describe('postedByOthers', () => {
  it('leaves out my own, private, link, unshared and finished ops', () => {
    const ops = [
      shared({ id: 'theirs' }),
      shared({ id: 'live', startedAt: PULLED }),
      shared({ id: 'mine', characterId: 1 }),
      shared({ id: 'link', audience: { kind: 'link', id: null, name: '' } }),
      shared({ id: 'done', startedAt: 1, endedAt: 2 }),
      opFixture({ id: 'local', characterId: 9 }),
    ];
    expect(postedByOthers(ops, new Set([1]), PULLED).map((op) => op.id)).toEqual([
      'theirs',
      'live',
    ]);
  });
});

describe('matchesChoice', () => {
  const choice: FleetOpPostedChoice = {
    audiences: ['corp'],
    types: ['mining'],
    flyableOnly: false,
  };
  it('needs both the audience and the type', () => {
    expect(matchesChoice(shared({ type: 'mining' }), choice)).toBe(true);
    expect(matchesChoice(shared({ type: 'combat' }), choice)).toBe(false);
    const alliance = { ...corp, kind: 'alliance' as const };
    expect(matchesChoice(shared({ type: 'mining', audience: alliance }), choice)).toBe(false);
  });
});
