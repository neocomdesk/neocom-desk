import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';

const mocks = vi.hoisted(() => ({ begin: vi.fn(), off: vi.fn() }));
vi.mock('@/app/loginFlow', () => ({ beginCorpKillmailsLogin: mocks.begin }));
vi.mock('./killmailGrant', () => ({ turnOffCorpKillmails: mocks.off }));
vi.mock('@/features/character/useCharacters', () => ({
  useCharacterNames: () => new Map([[1, 'Mira Sol']]),
}));
vi.mock('@/stores/activeCharacter', () => ({
  useActiveCharacter: (select: (s: { activeCharacterId: number }) => unknown) =>
    select({ activeCharacterId: 1 }),
}));
vi.mock('../owner', () => ({ useActiveCorporationId: () => 98000001 }));

import type { KillmailSource } from '../srpClaimTypes';
import { KillmailSourceStrip } from './KillmailSourceStrip';

const changed = vi.fn();
const HELD = { characterId: 1, characterName: 'Mira Sol' };
const show = (source: KillmailSource, state: unknown = null) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/corp/srp/detected', state }]}>
      <KillmailSourceStrip source={source} onChanged={changed} />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.begin.mockResolvedValue(undefined);
  mocks.off.mockResolvedValue(undefined);
});

describe('KillmailSourceStrip', () => {
  it('says what is read and stored before a Director goes to EVE', async () => {
    show({ status: 'off', canManage: true });
    await userEvent.click(screen.getByRole('button', { name: 'Turn on corporation killmails' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/every 15 minutes, with Mira Sol's EVE login/)).toBeInTheDocument();
    expect(dialog.getByText(/Kills are not kept/)).toBeInTheDocument();
    expect(mocks.begin).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole('button', { name: 'Continue to EVE login' }));
    expect(mocks.begin).toHaveBeenCalledWith(1, 98000001);
  });

  it('gives an officer who cannot act the state only, and nothing when it is off', () => {
    const { unmount } = show({ status: 'off', canManage: false });
    expect(screen.queryByText(/zKillboard/)).toBeNull();
    unmount();
    show({ status: 'on', canManage: false, characterId: 2, characterName: 'Dax' });
    expect(screen.getByText(/on with Dax's login/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('does not call a source on when its reads have stopped working', () => {
    show({ status: 'on', canManage: true, ...HELD, late: true });
    expect(screen.getByText(/No read has worked for over 3 hours/)).toBeInTheDocument();
    expect(screen.queryByText(/First read within/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Turn off' })).toBeInTheDocument();
  });

  it('can go to EVE after a dismissed stop, with focus on the button that stays', async () => {
    const { rerender } = show({ status: 'stopped', canManage: true, ...HELD });
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    const main = screen.getByRole('button', { name: 'Turn on corporation killmails' });
    await waitFor(() => expect(main).toHaveFocus());
    rerender(
      <MemoryRouter>
        <KillmailSourceStrip source={{ status: 'off', canManage: true }} onChanged={changed} />
      </MemoryRouter>
    );
    expect(main).toBeInTheDocument();
    expect(main).toHaveFocus();
    await userEvent.click(main);
    await userEvent.click(screen.getByRole('button', { name: 'Continue to EVE login' }));
    expect(mocks.begin).toHaveBeenCalledWith(1, 98000001);
  });

  it('turns off after a confirmation, as the holder or as another Director', async () => {
    const { unmount } = show({ status: 'on', canManage: false, ...HELD, lastReadAt: Date.now() });
    expect(screen.getByText(/on with Mira Sol's login/)).toBeInTheDocument();
    const press = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Turn off' }));
      await userEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Turn off' })
      );
    };
    await press();
    expect(mocks.off).toHaveBeenLastCalledWith({
      characterId: 1,
      corporationId: 98000001,
      asHolder: true,
    });
    await waitFor(() => expect(changed).toHaveBeenCalled());
    unmount();
    show({ status: 'on', canManage: true, characterId: 2, characterName: 'Dax' });
    expect(screen.getByText(/First read within 15 minutes/)).toBeInTheDocument();
    await press();
    expect(mocks.off).toHaveBeenLastCalledWith(expect.objectContaining({ asHolder: false }));
  });

  it('says why it stopped, and can be turned on again or dismissed', async () => {
    show({ status: 'stopped', canManage: true, ...HELD, stoppedReason: 'role-lost' });
    expect(screen.getByText(/stopped: Mira Sol is no longer a Director/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn on corporation killmails' })).toBeEnabled();
    mocks.off.mockRejectedValueOnce(new Error('down'));
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Try again/);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(changed).toHaveBeenCalled());
  });

  it.each([
    ['status', { status: 'cancelled' }, 'Cancelled. Nothing was turned on.'],
    [
      'status',
      {
        status: 'mismatch',
        expectedCharacterId: 1,
        authorizedCharacterId: 2,
        authorizedName: 'Dax',
      },
      'You authorized Dax, but your active Character is Mira Sol. Nothing was turned on.',
    ],
    [
      'alert',
      { status: 'failed', characterId: 1, reason: 'not-a-director' },
      'Only a CEO or Director can turn this on.',
    ],
    [
      'alert',
      { status: 'failed', characterId: 1, reason: 'something-new' },
      "Couldn't turn on corporation killmails. Try again.",
    ],
  ])(
    'tells the Director how the EVE login ended, as a %s: %o',
    async (role, corpKillmailGrant, message) => {
      show({ status: 'off', canManage: true }, { corpKillmailGrant });
      await waitFor(() => expect(screen.getByRole(role)).toHaveTextContent(message));
    }
  );
});
