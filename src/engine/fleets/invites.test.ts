import { describe, expect, it } from 'vitest';
import { invitedAtOf, openInvites, withInvite } from './invites';
import { opFixture, signUpFixture } from './testOps';

const NOW = 100 * 60_000;
const minutesAgo = (n: number) => NOW - n * 60_000;
const live = { startedAt: minutesAgo(30) };

describe('withInvite', () => {
  it('marks the pilot on both lists and nobody else', () => {
    const op = opFixture({
      signUps: [signUpFixture(2), signUpFixture(3)],
      waiting: [signUpFixture(2)],
    });
    const next = withInvite(op, 2, NOW);
    expect(next.signUps.map((s) => s.invitedAt)).toEqual([NOW, undefined]);
    expect(next.waiting.map((w) => w.invitedAt)).toEqual([NOW]);
  });
});

describe('invitedAtOf', () => {
  it('is the latest invite on either list', () => {
    const op = opFixture({
      signUps: [signUpFixture(2, { invitedAt: 5 })],
      waiting: [signUpFixture(2, { invitedAt: 9 }), signUpFixture(3)],
    });
    expect(invitedAtOf(op, 2)).toBe(9);
    expect(invitedAtOf(op, 3)).toBeNull();
    expect(invitedAtOf(op, 4)).toBeNull();
  });

  it('is spent once the pilot has been in fleet since', () => {
    const seenUntil = (to: number) => ({
      lastReadAt: NOW,
      gaps: [],
      pilots: [{ characterId: 2, spans: [{ from: 1, to, shipTypeId: 1, systemId: 1 }] }],
    });
    const op = { ...live, signUps: [signUpFixture(2, { invitedAt: minutesAgo(5) })] };
    expect(invitedAtOf(opFixture({ ...op, attendance: seenUntil(minutesAgo(2)) }), 2)).toBeNull();
    expect(invitedAtOf(opFixture({ ...op, attendance: seenUntil(minutesAgo(8)) }), 2)).toBe(
      minutesAgo(5)
    );
  });
});

describe('openInvites', () => {
  const invited = signUpFixture(2, { invitedAt: minutesAgo(1) });
  const mine = new Set([2]);

  it('shows my pilot’s recent invite while the op is live', () => {
    const op = opFixture({ ...live, signUps: [invited], waiting: [invited] });
    expect(openInvites(op, mine, NOW)).toEqual([
      { characterId: 2, name: 'Pilot 2', invitedAt: minutesAgo(1) },
    ]);
    expect(openInvites(op, new Set([3]), NOW)).toEqual([]);
  });

  it('goes for good once the pilot came and left', () => {
    const attendance = {
      lastReadAt: NOW,
      gaps: [],
      pilots: [
        { characterId: 2, spans: [{ from: 1, to: NOW - 1000, shipTypeId: 1, systemId: 1 }] },
      ],
    };
    expect(openInvites(opFixture({ ...live, signUps: [invited], attendance }), mine, NOW)).toEqual(
      []
    );
  });

  it('goes once the pilot is in fleet, the invite is old or the op is over', () => {
    const attendance = {
      lastReadAt: NOW,
      gaps: [],
      pilots: [
        { characterId: 2, spans: [{ from: minutesAgo(1), to: NOW, shipTypeId: 1, systemId: 1 }] },
      ],
    };
    const old = signUpFixture(2, { invitedAt: minutesAgo(10) });
    expect(openInvites(opFixture({ ...live, signUps: [invited], attendance }), mine, NOW)).toEqual(
      []
    );
    expect(openInvites(opFixture({ ...live, signUps: [old] }), mine, NOW)).toEqual([]);
    expect(
      openInvites(opFixture({ ...live, endedAt: NOW, signUps: [invited] }), mine, NOW)
    ).toEqual([]);
  });
});
