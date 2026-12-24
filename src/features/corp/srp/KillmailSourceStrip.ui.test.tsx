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
import { KillmailTurnOff } from './KillmailTurnOff';

const changed = vi.fn();
const HELD = { characterId: 1, characterName: 'Mira Sol' };
const show = (source: KillmailSource, state: unknown = null) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/corp/srp/detected', state }]}>
      <KillmailTurnOff source={source} onChanged={changed} />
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
    expect(dialog.getByText(/killmails, every 15 minutes/)).toBeInTheDocument();
    expect(dialog.getByText(/No kills/)).toBeInTheDocument();
    expect(dialog.getByText(/Mira Sol, encrypted on our server/)).toBeInTheDocument();
    expect(dialog.getByText(/The login is then deleted/)).toBeInTheDocument();
    expect(mocks.begin).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole('button', { name: 'Continue to EVE login' }));
    expect(mocks.begin).toHaveBeenCalledWith(1, 98000001);
  });

  it('gives an officer who cannot act the state only, and nothing when it is off', () => {
    const { unmount } = show({ status: 'off', canManage: false });
    expect(screen.queryByText(/zKillboard/)).toBeNull();
    unmount();
    show({ status: 'on', canManage: false, characterId: 2, characterName: 'Dax' });
    expect(screen.queryByText(/Dax/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    { status: 'stopped', stoppedReason: 'token-revoked' },
    { status: 'on', late: true },
  ] as const)('gives one short warning when background reads fail: %o', async (state) => {
    show({ ...state, canManage: true, ...HELD });
    expect(
      screen.getByText(
        "Unable to pull corporation killmails in the background with Mira Sol's login."
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Turn off/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Re-authorize' }));
    expect(mocks.begin).toHaveBeenCalledWith(1, 98000001);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks another Director for consent before their own login replaces the failed one', async () => {
    show({ status: 'stopped', canManage: true, characterId: 2, characterName: 'Dax' });
    await userEvent.click(screen.getByRole('button', { name: 'Re-authorize' }));
    expect(mocks.begin).not.toHaveBeenCalled();
    expect(within(screen.getByRole('dialog')).getByText(/Mira Sol, encrypted/)).toBeInTheDocument();
  });

  it.each(['role-lost', 'left-corp'])(
    'offers Setup when the holder is gone: %s',
    async (reason) => {
      show({
        status: 'stopped',
        canManage: true,
        characterId: 2,
        characterName: 'Dax',
        stoppedReason: reason,
      });
      expect(screen.queryByRole('button', { name: 'Re-authorize' })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Setup' }));
      expect(screen.getByRole('button', { name: 'Continue to EVE login' })).toBeInTheDocument();
      expect(mocks.begin).not.toHaveBeenCalled();
    }
  );

  it('cannot disable while the EVE login opens', async () => {
    mocks.begin.mockReturnValue(new Promise(() => {}));
    show({ status: 'stopped', canManage: true, ...HELD });
    await userEvent.click(screen.getByRole('button', { name: 'Re-authorize' }));
    await userEvent.click(screen.getByRole('button', { name: 'Disable' }));
    expect(mocks.off).not.toHaveBeenCalled();
  });

  it('explains what Disable does without disabling', async () => {
    show({ status: 'stopped', canManage: true, ...HELD });
    await userEvent.click(screen.getByRole('button', { name: 'What disabling does' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/still come through when members open the app/)).toBeInTheDocument();
    expect(mocks.off).not.toHaveBeenCalled();
  });

  it('lets a holder who lost the role disable, but not re-authorize', () => {
    show({ status: 'stopped', canManage: false, ...HELD });
    expect(screen.getByRole('button', { name: 'Disable' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Re-authorize' })).toBeNull();
  });

  it('can go to EVE after a disabled stop, with focus on the button that stays', async () => {
    const { rerender } = show({ status: 'stopped', canManage: true, ...HELD });
    await userEvent.click(screen.getByRole('button', { name: 'Disable' }));
    const main = screen.getByRole('button', { name: 'Re-authorize' });
    await waitFor(() => expect(main).toHaveFocus());
    rerender(
      <MemoryRouter>
        <KillmailTurnOff source={{ status: 'off', canManage: true }} onChanged={changed} />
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
    expect(screen.queryByText(/Mira Sol/)).toBeNull();
    const press = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Turn off corporation killmails' }));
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
    await press();
    expect(mocks.off).toHaveBeenLastCalledWith(expect.objectContaining({ asHolder: false }));
  });

  it('says so when Disable fails, and can try again', async () => {
    show({ status: 'stopped', canManage: true, ...HELD, stoppedReason: 'role-lost' });
    mocks.off.mockRejectedValueOnce(new Error('down'));
    await userEvent.click(screen.getByRole('button', { name: 'Disable' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Try again/);
    await userEvent.click(screen.getByRole('button', { name: 'Disable' }));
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
