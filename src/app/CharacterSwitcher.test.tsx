import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { SCOPE_GROUPS } from '@/esi/registry';
import { scopesForGroup } from '@/esi/scopes';
import { COARSE_POINTER_QUERY } from '@/lib/useMediaQuery';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { seedCharacter, seedGrant } from '@/test/seed';
import { CharacterSwitcher } from './CharacterSwitcher';
import { beginAddCharacterLogin } from './loginFlow';

vi.mock('./loginFlow', () => ({ beginAddCharacterLogin: vi.fn(async () => undefined) }));

const TOTAL = SCOPE_GROUPS.length;

async function seed(id: number, name: string, n: number) {
  await seedCharacter(id, name, { addedAt: id });
  await seedGrant(
    id,
    SCOPE_GROUPS.slice(0, n).flatMap((group) => [...scopesForGroup(group)])
  );
}

function Where() {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

function show(onNavigate?: () => void) {
  render(
    <MemoryRouter initialEntries={['/overview']}>
      <CharacterSwitcher onNavigate={onNavigate} />
      <Where />
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await db.characters.clear();
  await db.tokens.clear();
  await seed(1, 'Aria', TOTAL);
  await seed(2, 'Kestrel', 3);
  await seed(3, 'Marsha', 1);
  useActiveCharacter.setState({ activeCharacterId: 2, hydrated: true });
});

describe('CharacterSwitcher', () => {
  it('lists every Character with its count, marking the active one', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Kestrel' })).toHaveAttribute(
      'aria-current',
      'true'
    );
    expect(within(dialog).getByRole('button', { name: /Permissions for Aria$/ })).toHaveTextContent(
      `${TOTAL} of ${TOTAL} Permissions`
    );
    expect(
      within(dialog).getByRole('button', { name: /Permissions for Marsha$/ })
    ).toHaveTextContent(`1 of ${TOTAL} Permissions`);
    expect(within(dialog).queryByRole('progressbar')).toBeNull();
  });

  it('switches Character on a row press and stays on the page', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Aria' }));
    await waitFor(() => expect(useActiveCharacter.getState().activeCharacterId).toBe(1));
    expect(screen.getByTestId('where')).toHaveTextContent('/overview');
  });

  it('opens Permissions from a row count, switching to that Character first', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    await userEvent.click(await screen.findByRole('button', { name: /Permissions for Marsha$/ }));
    await waitFor(() => expect(useActiveCharacter.getState().activeCharacterId).toBe(3));
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent('/settings/permissions')
    );
  });

  it('tells a host sheet to close when Permissions or Manage characters leaves the page', async () => {
    const onNavigate = vi.fn();
    show(onNavigate);
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    await userEvent.click(await screen.findByRole('button', { name: /Permissions for Marsha$/ }));
    await waitFor(() => expect(onNavigate).toHaveBeenCalledTimes(1));
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    await userEvent.click(await screen.findByRole('link', { name: 'Manage characters' }));
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

  it('links to the Characters page', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    expect(await screen.findByRole('link', { name: 'Manage characters' })).toHaveAttribute(
      'href',
      '/characters'
    );
  });

  it('starts the add-character login from the list', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Add character' }));
    expect(beginAddCharacterLogin).toHaveBeenCalledTimes(1);
  });

  it('renders nothing for a single Character', async () => {
    await db.characters.delete(1);
    await db.characters.delete(3);
    const { container } = render(
      <MemoryRouter>
        <CharacterSwitcher />
      </MemoryRouter>
    );
    await waitFor(() => expect(db.characters.count()).resolves.toBe(1));
    expect(container).toBeEmptyDOMElement();
  });

  it('has no search box for a small account', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    await screen.findByRole('dialog');
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('filters a large account by name and picks the first match on Enter', async () => {
    await seed(4, 'Niko', 1);
    await seed(5, 'Orla', 1);
    await seed(6, 'Zed Runner', 1);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    const box = await screen.findByRole('searchbox', { name: 'Search Characters' });
    expect(box).toHaveFocus();
    await userEvent.type(box, '{Enter}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.type(box, 'qqq');
    expect(screen.getAllByText('No Characters match.').length).toBeGreaterThan(0);
    await userEvent.clear(box);
    await userEvent.type(box, 'RUNN');
    expect(screen.queryByRole('button', { name: 'Aria' })).toBeNull();
    await userEvent.type(box, '{Enter}');
    await waitFor(() => expect(useActiveCharacter.getState().activeCharacterId).toBe(6));
    await userEvent.click(screen.getByRole('button', { name: 'Characters' }));
    expect(await screen.findByRole('searchbox')).toHaveValue('');
  });

  it('leaves the search box unfocused on a touch screen, so no keyboard opens', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query === COARSE_POINTER_QUERY,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList
    );
    await seed(4, 'Niko', 1);
    await seed(5, 'Orla', 1);
    await seed(6, 'Zed Runner', 1);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Characters' }));
    expect(await screen.findByRole('searchbox')).not.toHaveFocus();
    vi.restoreAllMocks();
  });
});
