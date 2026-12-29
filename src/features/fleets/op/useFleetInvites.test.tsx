import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { EMPTY_ATTENDANCE } from '@/engine/fleets/attendance';
import { opFixture, signUpFixture } from '@/engine/fleets/testOps';
import type { FleetOp } from '@/engine/fleets/types';
import { ESI_REGISTRY } from '@/esi/registry';
import { renderPageRoute } from '@/test/renderPage';
import { seedCharacter, seedGrant } from '@/test/seed';
import { FleetOpPage } from '@/routes/FleetOpPage';

const send = vi.hoisted(() => vi.fn());
vi.mock('../sendFleetInvite', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../sendFleetInvite')>()),
  sendFleetInvite: send,
}));

const report = vi.hoisted(() => vi.fn());
vi.mock('../fleetSync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../fleetSync')>()),
  reportInvite: report,
}));

const LIVE = Date.now() - 3_600_000;

const show = async (patch: Partial<FleetOp> = {}, tab = 'signups') => {
  await db.fleetOps.put(
    opFixture({
      name: 'Home defence',
      startedAt: LIVE,
      signUps: [signUpFixture(2)],
      waiting: [signUpFixture(3)],
      ...patch,
    })
  );
  window.history.pushState({}, '', `/fleets/op-1?tab=${tab}`);
  renderPageRoute('/fleets/:opId', <FleetOpPage />);
  await screen.findByRole('heading', { name: 'Home defence' });
};

const row = async (list: string, pilot: string) =>
  within(
    (await within(await screen.findByRole('table', { name: list })).findByText(pilot)).closest(
      'tr'
    )!
  );

describe('fleet invites', () => {
  beforeEach(async () => {
    send.mockReset();
    report.mockReset().mockResolvedValue(true);
    await db.fleetOps.clear();
    await db.tokens.clear();
    await seedCharacter(1, 'Creator');
    await seedGrant(1, [
      ESI_REGISTRY.getCharacterFleet.scope!,
      ESI_REGISTRY.postFleetMember.scope!,
    ]);
  });

  it.each([
    ['Waitlist', 'Pilot 3', 3],
    ['Sign-ups', 'Pilot 2', 2],
  ])('invites from the %s and offers it again', async (list, pilot, characterId) => {
    send.mockResolvedValue({ ok: true });
    await show();
    await userEvent.click((await row(list, pilot)).getByRole('button', { name: 'Invite' }));
    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'op-1' }),
      characterId
    );
    await waitFor(async () =>
      expect((await row(list, pilot)).getByRole('button', { name: 'Invite again' })).toBeVisible()
    );
    expect((await row(list, pilot)).getByText('Invited')).toBeVisible();
    expect((await row(list, pilot)).queryByRole('button', { name: 'Copy name' })).toBeNull();
  });

  it('says why at the press when EVE refuses, and keeps Invite last', async () => {
    send.mockResolvedValue({ ok: false, failure: { kind: 'refused', message: 'Not online' } });
    await show();
    await userEvent.click(
      (await row('Waitlist', 'Pilot 3')).getByRole('button', { name: 'Invite' })
    );
    expect(await screen.findByText(/^Pilot 3: .*Not online/)).toBeVisible();
    const buttons = (await row('Waitlist', 'Pilot 3')).getAllByRole('button');
    const names = buttons.map((button) => button.textContent);
    expect(names.indexOf('Copy name')).toBe(names.indexOf('Invite') - 1);
  });

  it('tells the boss when the pilot got no pop-up', async () => {
    send.mockResolvedValue({ ok: true });
    report.mockResolvedValue(false);
    await show();
    await userEvent.click(
      (await row('Waitlist', 'Pilot 3')).getByRole('button', { name: 'Invite' })
    );
    expect(
      await screen.findByText('Pilot 3 was invited in EVE but got no pop-up from the app.')
    ).toBeVisible();
    expect(await (await row('Waitlist', 'Pilot 3')).findByText('Invited')).toBeVisible();
  });

  const pilots = () =>
    within(screen.getByRole('table', { name: 'Sign-ups' }))
      .getAllByText(/^Pilot \d$/)
      .map((cell) => cell.textContent);
  const inFleet = (characterId: number) => {
    const readAt = Date.now();
    const spans = [{ from: LIVE, to: readAt, shipTypeId: 1, systemId: 1 }];
    return { ...EMPTY_ATTENDANCE, lastReadAt: readAt, pilots: [{ characterId, spans }] };
  };

  it('puts who to invite first once the op goes live: coming, then maybe, then in fleet', async () => {
    const signUps = [
      signUpFixture(2, { at: 1 }),
      signUpFixture(4, { at: 2, answer: 'maybe' }),
      signUpFixture(5, { at: 3 }),
    ];
    await show({ startedAt: null, signUps, waiting: [] });
    await waitFor(() => expect(pilots()).toEqual(['Pilot 2', 'Pilot 4', 'Pilot 5']));
    await db.fleetOps.update('op-1', { startedAt: LIVE, attendance: inFleet(2) });
    await waitFor(() => expect(pilots()).toEqual(['Pilot 5', 'Pilot 4', 'Pilot 2']));
  });

  it('keeps Maybe and Not ready beside the name where their columns are dropped', async () => {
    const signUps = [
      signUpFixture(2, {
        skills: { missing: [], canFlyFitIds: [] },
        readiness: { ready: true, assetsAt: 1 },
      }),
      signUpFixture(4, {
        answer: 'maybe',
        skills: { missing: [], canFlyFitIds: [] },
        readiness: { ready: false, assetsAt: 1 },
      }),
    ];
    await show({ signUps, waiting: [] });
    expect(screen.queryByRole('columnheader', { name: /Answer/ })).toBeNull();
    const maybe = await row('Sign-ups', 'Pilot 4');
    expect(maybe.getByText('Maybe')).toBeVisible();
    expect(maybe.getByText('Not ready')).toBeVisible();
    const coming = await row('Sign-ups', 'Pilot 2');
    expect(coming.queryByText('Coming')).toBeNull();
    expect(coming.queryByText('Ready')).toBeNull();
  });

  it('does not call an invite without an answer failed', async () => {
    send.mockResolvedValue({ ok: false, failure: { kind: 'unconfirmed' } });
    await show();
    await userEvent.click(
      (await row('Waitlist', 'Pilot 3')).getByRole('button', { name: 'Invite' })
    );
    expect(await (await row('Waitlist', 'Pilot 3')).findByText('No answer')).toBeVisible();
    expect(screen.queryByText('Invite failed')).toBeNull();
  });

  it('offers the name to copy when EVE refuses', async () => {
    send.mockResolvedValue({ ok: false, failure: { kind: 'refused', message: 'Not online' } });
    await show();
    await userEvent.click(
      (await row('Waitlist', 'Pilot 3')).getByRole('button', { name: 'Invite' })
    );
    expect(await (await row('Waitlist', 'Pilot 3')).findByText('Invite failed')).toBeVisible();
    expect(
      (await row('Waitlist', 'Pilot 3')).getByRole('button', { name: 'Copy name' })
    ).toBeVisible();
    expect((await db.fleetOps.get('op-1'))!.waiting[0]!.invitedAt).toBeUndefined();
  });

  it('asks for the permission on the first press instead of sending', async () => {
    await seedGrant(1, [ESI_REGISTRY.getCharacterFleet.scope!]);
    await show();
    await (await row('Waitlist', 'Pilot 3')).findByRole('button', { name: 'Copy name' });
    await userEvent.click(
      (await row('Waitlist', 'Pilot 3')).getByRole('button', { name: 'Invite' })
    );
    expect(await screen.findByRole('dialog', { name: 'Invite to fleet' })).toHaveTextContent(
      /Fleet invites/
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('has no Invite for a pilot already in fleet', async () => {
    const pilots = [
      { characterId: 2, spans: [{ from: LIVE, to: LIVE + 1, shipTypeId: 1, systemId: 1 }] },
    ];
    await show({ attendance: { ...EMPTY_ATTENDANCE, lastReadAt: LIVE + 1, pilots } });
    await row('Sign-ups', 'Pilot 2');
    expect(screen.getAllByRole('button', { name: 'Invite' })).toHaveLength(1);
  });

  it.each([
    ['a planned op', { startedAt: null }],
    ['a creator who is not the boss', { bossId: 9 }],
  ])('leaves Copy name for %s', async (_, patch) => {
    await show(patch);
    expect(
      (await row('Waitlist', 'Pilot 3')).getByRole('button', { name: 'Copy name' })
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Invite' })).toBeNull();
  });

  it('tells an invited pilot to accept it in EVE', async () => {
    await show(
      { characterId: 9, bossId: 9, signUps: [signUpFixture(1, { invitedAt: Date.now() })] },
      'overview'
    );
    expect(await screen.findByText('Accept it in EVE as Pilot 1.')).toBeVisible();
  });
});
