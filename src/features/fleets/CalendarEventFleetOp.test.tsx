import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { CalendarEventFleetOp } from './CalendarEventFleetOp';
import { useFleetCommand } from './fleetCommandStore';
import { newFleetOp } from './fleetStore';

const STARTS_AT = Date.parse('2027-01-06T12:00:00Z');

const op = (name: string, calendarEventId: number | null) =>
  newFleetOp(
    {
      name,
      type: 'combat',
      audience: { kind: 'private', id: null, name: '' },
      startsAt: Date.now() + 86_400_000,
      formUp: '',
      briefing: '',
      calendarEventId,
      fits: [],
      takesSignUps: false,
      hasWaitlist: false,
      pilotLimit: 50,
      reimbursement: null,
      discordSkip: false,
    },
    { characterId: 1, name: 'Test Pilot' }
  );

function show() {
  const onLeave = vi.fn();
  render(
    <MemoryRouter>
      <CalendarEventFleetOp eventId={7} title="Moon pop" startsAt={STARTS_AT} onLeave={onLeave} />
    </MemoryRouter>
  );
  return onLeave;
}

afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(async () => {
  await db.fleetOps.clear();
});

describe('CalendarEventFleetOp', () => {
  it('makes an op from the event in one press when there is none to link', async () => {
    const run = vi.spyOn(useFleetCommand.getState(), 'run').mockImplementation(() => {});
    const onLeave = show();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Make fleet op' }));
    expect(onLeave).toHaveBeenCalled();
    expect(run).toHaveBeenCalledWith({
      kind: 'new',
      initial: { name: 'Moon pop', startsAt: STARTS_AT, calendarEventId: 7 },
    });
  });

  it('links a planned op from the menu, then opens it', async () => {
    const planned = op('Sunday fleet', null);
    await db.fleetOps.put(planned);
    show();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Fleet op' }));
    expect(screen.getByRole('menuitem', { name: 'Make fleet op' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Sunday fleet' }));
    await waitFor(async () => expect((await db.fleetOps.get(planned.id))?.calendarEventId).toBe(7));
    expect(await screen.findByRole('link', { name: 'Open Sunday fleet' })).toHaveAttribute(
      'href',
      `/fleets/${planned.id}`
    );
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Open Sunday fleet' })).toHaveFocus()
    );
  });

  it('still makes a new op from the menu', async () => {
    const run = vi.spyOn(useFleetCommand.getState(), 'run').mockImplementation(() => {});
    await db.fleetOps.put(op('Sunday fleet', null));
    show();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Fleet op' }));
    await user.click(screen.getByRole('menuitem', { name: 'Make fleet op' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith(expect.objectContaining({ kind: 'new' })));
  });
});
