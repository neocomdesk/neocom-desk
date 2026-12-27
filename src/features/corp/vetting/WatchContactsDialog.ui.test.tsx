import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { VETTING_DEFAULT_SETTINGS, type VettingSettings } from '@/engine/vetting';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { VettingSettingsPatch } from './vettingBackend';
import { VettingSettingsView } from './VettingSettingsView';
import { loadRedContacts, type RedContact } from './watchContacts';

vi.mock('./watchContacts', async (original) => ({
  ...(await original<typeof import('./watchContacts')>()),
  loadRedContacts: vi.fn(),
}));

const CHARACTER = 91;
const CORP_SCOPE = 'esi-corporations.read_contacts.v1';
const ALLIANCE_SCOPE = 'esi-alliances.read_contacts.v1';
const RED: RedContact[] = [
  { id: 98000002, name: 'Cinder Vow', category: 'corporation', standing: -10 },
  { id: 2119000003, name: 'Cinder Vow', category: 'character', standing: -10 },
  { id: 2119000005, name: 'Osric Tane', category: 'character', standing: -5 },
];
const filler = (count: number): VettingSettings['watchlist'] =>
  Array.from({ length: count }, (_, i) => ({
    id: 98500000 + i,
    name: `Filler ${i}`,
    category: 'corporation',
  }));

const patches: VettingSettingsPatch[] = [];
let fail = false;

function Harness({ watchlist }: { watchlist: VettingSettings['watchlist'] }) {
  const [settings, setSettings] = useState<VettingSettings>({
    ...VETTING_DEFAULT_SETTINGS,
    watchlist,
  });
  return (
    <VettingSettingsView
      characterId={CHARACTER}
      settings={settings}
      section="watchlist"
      invites={0}
      onManageInvites={() => {}}
      onSave={async (patch) => {
        patches.push(patch);
        if (fail) throw Object.assign(new Error('x'), { details: { reason: 'watchlist-full' } });
        const next = {
          ...settings,
          watchlist: [
            ...settings.watchlist,
            ...RED.filter(({ id }) => patch.addWatchIds?.includes(id)),
          ],
        };
        setSettings(next);
        return next;
      }}
    />
  );
}

async function setup(scopes: string[], watchlist: VettingSettings['watchlist'] = []) {
  await db.tokens.put({
    characterId: CHARACTER,
    accessToken: 'a',
    refreshToken: 'r',
    expiresAt: Date.now() + 60_000,
    scopes,
  });
  useActiveCharacter.setState({ activeCharacterId: CHARACTER, hydrated: true });
  render(
    <MemoryRouter>
      <Harness watchlist={watchlist} />
    </MemoryRouter>
  );
}

const openPicker = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Add from contacts' }));
  return within(await screen.findByRole('dialog', { name: 'Add from contacts' }));
};

beforeEach(() => {
  patches.length = 0;
  fail = false;
  vi.mocked(loadRedContacts).mockReset().mockResolvedValue(RED);
});
afterEach(async () => {
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  await db.tokens.clear();
});

describe('Add from contacts', () => {
  it('is absent without either contact scope', async () => {
    await setup(['esi-characters.read_contacts.v1']);
    await screen.findByRole('button', { name: 'Add' });
    await waitFor(async () => expect(await db.tokens.count()).toBe(1));
    expect(screen.queryByRole('button', { name: 'Add from contacts' })).toBeNull();
  });

  it('names the one list it can read', async () => {
    await setup([ALLIANCE_SCOPE]);
    const picker = await openPicker();
    expect(await picker.findByText(/^Your alliance's contacts/)).toBeInTheDocument();
  });

  it('adds only the one picked of two that share a name, by id', async () => {
    await setup([CORP_SCOPE, ALLIANCE_SCOPE]);
    const picker = await openPicker();
    await userEvent.click(await picker.findByRole('checkbox', { name: /Cinder Vow Corporation/ }));
    await userEvent.click(picker.getByRole('button', { name: 'Add 1' }));
    expect((await screen.findAllByText('Added 1 to the watchlist.')).length).toBeGreaterThan(0);
    expect(patches).toEqual([{ addWatchIds: [98000002] }]);
    expect(screen.queryByRole('dialog')).toBeNull();

    const again = await openPicker();
    expect(await again.findAllByRole('checkbox')).toHaveLength(2);
    expect(again.queryByRole('checkbox', { name: /Corporation/ })).toBeNull();
  });

  it('says how many do not fit, before and after', async () => {
    await setup([CORP_SCOPE], filler(198));
    const picker = await openPicker();
    await picker.findAllByRole('checkbox');
    await userEvent.click(picker.getByRole('button', { name: 'Select all' }));
    expect(
      picker.getAllByText('Room for 2 more, worst standing first. 1 will not be added.').length
    ).toBeGreaterThan(0);
    await userEvent.click(picker.getByRole('button', { name: 'Add 2' }));
    expect(
      (await screen.findAllByText('Added 2 to the watchlist. 1 did not fit.')).length
    ).toBeGreaterThan(0);
    expect(patches).toEqual([{ addWatchIds: [98000002, 2119000003] }]);
  });

  it('is inert when the watchlist is full', async () => {
    await setup([CORP_SCOPE], filler(200));
    const button = await screen.findByRole('button', { name: 'Add from contacts' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('selects only what the search shows and keeps earlier ticks', async () => {
    await setup([CORP_SCOPE]);
    const picker = await openPicker();
    await userEvent.click(await picker.findByRole('checkbox', { name: /Osric/ }));
    await userEvent.type(picker.getByRole('searchbox', { name: 'Search contacts' }), 'cinder');
    await userEvent.click(picker.getByRole('button', { name: 'Select all' }));
    expect(picker.getByRole('button', { name: 'Add 3' })).toBeInTheDocument();
    await userEvent.click(picker.getByRole('button', { name: 'Select none' }));
    expect(picker.getByRole('button', { name: 'Add 1' })).toBeInTheDocument();
  });

  it('keeps the ticks and says why when the save fails', async () => {
    fail = true;
    await setup([CORP_SCOPE]);
    const picker = await openPicker();
    await userEvent.click(await picker.findByRole('checkbox', { name: /Osric/ }));
    await userEvent.click(picker.getByRole('button', { name: 'Add 1' }));
    expect(await picker.findByText('The watchlist is full.')).toBeInTheDocument();
    expect(picker.getByRole('checkbox', { name: /Osric/ })).toBeChecked();
  });

  it('offers a retry when the contacts could not be read', async () => {
    vi.mocked(loadRedContacts).mockRejectedValueOnce(new Error('down'));
    await setup([CORP_SCOPE]);
    const picker = await openPicker();
    await userEvent.click(await picker.findByRole('button', { name: 'Try again' }));
    expect(await picker.findAllByRole('checkbox')).toHaveLength(3);
  });
});
