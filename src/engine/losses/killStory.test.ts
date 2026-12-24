import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '@/lib/age';
import { buildKillStory as build, type NearbyKill } from './killStory';

const T0 = Date.UTC(2026, 11, 24, 1, 43);
const HERE = 30002813;
const NEXT_DOOR = 30002809;
const RAVEN = 638;
const CAPSULE = 670;

const kill = (killmailId: number, minutes: number, more: Partial<NearbyKill> = {}): NearbyKill => ({
  killmailId,
  hash: `h${killmailId}`,
  time: T0 + minutes * MINUTE_MS,
  systemId: HERE,
  victim: { characterId: killmailId * 10, shipTypeId: RAVEN, corporationId: 98000000 + killmailId },
  victimName: null,
  attackerIds: [killmailId * 100],
  value: 1_000,
  locationName: null,
  ...more,
});

const subject = kill(1, 0, { attackerIds: [901, 902, 903] });

const buildKillStory = (of: NearbyKill, nearby: NearbyKill[], maxRows = 7) =>
  build(of, nearby, { maxRows });

describe('buildKillStory', () => {
  it('lists kills an hour either side in time order, around the kill itself', () => {
    const story = buildKillStory(subject, [kill(4, 61), kill(3, 20), kill(2, -60), kill(5, -61)]);
    expect(story.rows.map((row) => row.kill.killmailId)).toEqual([2, 1, 3]);
    expect(story.rows.map((row) => row.minutes)).toEqual([-60, 0, 20]);
    expect(story.rows.map((row) => row.isSubject)).toEqual([false, true, false]);
    expect(story.kills).toBe(3);
    expect(story.value).toBe(3_000);
  });

  it('takes the feed’s own copy of the kill once, for its value and place', () => {
    const story = buildKillStory(subject, [{ ...subject, value: 500, locationName: 'Gate' }]);
    expect(story.kills).toBe(1);
    expect(story.value).toBe(500);
    expect(story.rows[0]!.kill.locationName).toBe('Gate');
  });

  it('counts every killmail per system', () => {
    const story = buildKillStory(subject, [
      kill(2, 1),
      kill(3, 2, { systemId: NEXT_DOOR }),
      kill(3, 2, { systemId: NEXT_DOOR }),
    ]);
    expect([...story.countBySystem]).toEqual([
      [HERE, 2],
      [NEXT_DOOR, 1],
    ]);
  });

  it('joins a pod to the ship it left, with the values summed', () => {
    const pod = kill(2, 2, {
      victim: { characterId: 10, shipTypeId: CAPSULE, corporationId: null },
      value: 10,
    });
    const story = buildKillStory(subject, [pod]);
    expect(story.rows).toHaveLength(1);
    expect(story.rows[0]).toMatchObject({ isSubject: true, pods: 1, value: 1_010 });
    expect(story.kills).toBe(2);
  });

  it('gives a pod kill its own row, apart from the ship it left', () => {
    const pod = kill(2, 2, {
      victim: { characterId: 10, shipTypeId: CAPSULE, corporationId: null },
    });
    const story = buildKillStory(pod, [subject]);
    expect(story.rows.map((row) => [row.kill.killmailId, row.isSubject, row.pods])).toEqual([
      [1, false, 0],
      [2, true, 0],
    ]);
  });

  it('names how another kill ties to this one', () => {
    const tieOf = (more: Partial<NearbyKill>) =>
      buildKillStory(subject, [kill(2, 5, more)]).rows[1]!.tie;
    expect(tieOf({ attackerIds: [901, 902, 7] })).toBe('sameAttackers');
    expect(tieOf({ attackerIds: [901, 7] })).toBeNull();
    expect(tieOf({ attackerIds: [901] })).toBe('sameAttackers');
    expect(tieOf({ victim: { characterId: 902, shipTypeId: RAVEN, corporationId: null } })).toBe(
      'attackerLost'
    );
    expect(tieOf({ attackerIds: [10, 901, 902] })).toBe('victimScored');
    expect(tieOf({ victim: { characterId: 5, shipTypeId: RAVEN, corporationId: 98000001 } })).toBe(
      'corpmateLost'
    );
    expect(tieOf({})).toBeNull();
  });

  it('does not call two pilots of an NPC corporation corpmates', () => {
    const inNpcCorp = (characterId: number) => ({
      victim: { characterId, shipTypeId: RAVEN, corporationId: 1000170 },
    });
    const story = buildKillStory({ ...subject, ...inNpcCorp(10) }, [kill(2, 5, inNpcCorp(20))]);
    expect(story.rows[1]!.tie).toBeNull();
  });

  it('keeps tied kills, then the nearest in time, when there are too many', () => {
    const crowd = Array.from({ length: 20 }, (_, i) => kill(100 + i, 1 + i));
    const tied = kill(2, 50, { attackerIds: [901, 902] });
    const story = buildKillStory(subject, [...crowd, tied], 4);
    expect(story.rows.map((row) => row.kill.killmailId)).toEqual([1, 100, 101, 2]);
    expect(story.more).toBe(18);
    expect(story.kills).toBe(22);
  });

  it('counts the pods of rows it leaves out', () => {
    const ship = kill(2, 10);
    const pod = kill(3, 11, {
      victim: { characterId: 20, shipTypeId: CAPSULE, corporationId: null },
    });
    expect(buildKillStory(subject, [ship, pod], 1).more).toBe(2);
  });

  it('has no total value unless every kill carries one', () => {
    expect(buildKillStory({ ...subject, value: null }, [kill(2, 5)]).value).toBeNull();
    expect(buildKillStory({ ...subject, value: null }, []).value).toBeNull();
  });
});
