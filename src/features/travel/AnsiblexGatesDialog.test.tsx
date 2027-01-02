import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { db } from '@/db';
import type { BridgePilot } from '@/engine/route/ansiblex';
import type { SolarSystemEntry } from '@/sde/marketTypes';
import { AnsiblexGatesDialog } from './AnsiblexGatesDialog';

const pilot = vi.hoisted(() => ({
  current: { allianceId: undefined, holders: null } as BridgePilot,
}));
vi.mock('@/features/route/bridgeAccess', () => ({ useBridgePilot: () => pilot.current }));

const ONE_DQ = 30004759;
const J5A = 30004760;
const JITA = 30000142;

const SYSTEMS = new Map<number, SolarSystemEntry>([
  [ONE_DQ, { id: ONE_DQ, name: '1DQ1-A', security: -0.38, regionId: 10000060 }],
  [J5A, { id: J5A, name: 'J5A-IX', security: -0.2, regionId: 10000060 }],
  [JITA, { id: JITA, name: 'Jita', security: 0.95, regionId: 10000002 }],
]);

beforeEach(async () => {
  await db.ansiblexGates.clear();
  await db.characters.clear();
  pilot.current = { allianceId: undefined, holders: null };
});

describe('AnsiblexGatesDialog', () => {
  it('adds pasted gates on this device, and lists back the lines it could not read', async () => {
    render(<AnsiblexGatesDialog mode="paste" systems={SYSTEMS} onClose={() => {}} />);

    await userEvent.click(screen.getByRole('textbox', { name: 'Ansiblex, one per line' }));
    await userEvent.paste('1DQ1-A » J5A-IX - Delve Highway\nJ5A-IX » Nowhere\nJita » 1DQ1-A');
    await userEvent.click(screen.getByRole('button', { name: 'Add Ansiblex' }));

    expect(await screen.findByText('Added 1 Ansiblex.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/^Added 1 Ansiblex\. Line 2/)
    );
    expect(screen.getByText('Line 2: no system named Nowhere.')).toBeInTheDocument();
    expect(
      screen.getByText("Line 3: Jita isn't in nullsec, where Ansiblex stand.")
    ).toBeInTheDocument();
    expect(await db.ansiblexGates.toArray()).toEqual([
      expect.objectContaining({
        fromId: ONE_DQ,
        toId: J5A,
        name: '1DQ1-A » J5A-IX - Delve Highway',
        source: 'paste',
      }),
    ]);
    expect(await screen.findByText('1 Ansiblex known')).toBeInTheDocument();
  });

  it('marks the unread line, and follows it when a line above goes', async () => {
    render(<AnsiblexGatesDialog mode="paste" systems={SYSTEMS} onClose={() => {}} />);
    const box = screen.getByRole('textbox', { name: 'Ansiblex, one per line' });
    const marked = () =>
      [...document.querySelectorAll('li[data-error]')].map((line) => line.textContent);

    await userEvent.click(box);
    await userEvent.paste('1DQ1-A » J5A-IX\nJ5A-IX » Nowhere');
    await userEvent.click(screen.getByRole('button', { name: 'Add Ansiblex' }));
    await screen.findByText('Line 2: no system named Nowhere.');
    expect(marked()).toEqual(['2']);

    fireEvent.change(box, { target: { value: 'J5A-IX » Nowhere' } });
    expect(screen.getByText('Line 1: no system named Nowhere.')).toBeInTheDocument();
    expect(marked()).toEqual(['1']);
  });

  it('removes a gate from the list', async () => {
    await db.ansiblexGates.put({
      id: `paste:${ONE_DQ}:${J5A}`,
      fromId: ONE_DQ,
      toId: J5A,
      name: '1DQ1-A » J5A-IX',
      source: 'paste',
      foundBy: [],
      savedAt: 1,
    });
    render(<AnsiblexGatesDialog mode="search" systems={SYSTEMS} onClose={() => {}} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Remove 1DQ1-A » J5A-IX' }));

    await waitFor(async () => expect(await db.ansiblexGates.count()).toBe(0));
    expect(await screen.findByText('No Ansiblex known yet.')).toBeInTheDocument();
  });
});

describe('AnsiblexGatesDialog access', () => {
  const MINE = 99000001;

  it.each([
    ['one way', [MINE, 1], 'No access from J5A-IX'],
    ['both ways', [1, 1], 'No access'],
  ])('marks a bridge closed %s', async (_name, [near, far], mark) => {
    pilot.current = {
      allianceId: MINE,
      holders: new Map([
        [ONE_DQ, near],
        [J5A, far],
      ]),
    };
    await db.ansiblexGates.put({
      id: 'paste:a',
      fromId: ONE_DQ,
      toId: J5A,
      name: '1DQ1-A » J5A-IX',
      source: 'paste',
      foundBy: [],
      savedAt: 1,
    });
    render(<AnsiblexGatesDialog mode="search" systems={SYSTEMS} onClose={() => {}} />);
    expect(await screen.findByText(mark)).toBeInTheDocument();
  });
});
