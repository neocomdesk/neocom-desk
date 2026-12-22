import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { NO_CORP_CAPABILITIES } from '@/engine/corpRoles';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { useMoonsNavAttention } from '@/features/corp/moons/moonsNavAttention';
import { useCommandPalette } from '@/features/commandPalette/store';
import { DEFAULT_MOBILE_TABS, useMobileTabs } from '@/lib/mobileTabs';
import { claimSessionHint, hintSeenCount, resetSessionHints, useHintCounts } from '@/lib/hintFlags';
import { useHiddenNav, useNavColors, useRecentNav } from './navPreferences';
import { Layout } from './Layout';

vi.mock('@/features/corp/useCorpAccess', () => ({ useCorpAccess: vi.fn() }));
vi.mocked(useCorpAccess).mockReturnValue({
  state: 'none',
  capabilities: NO_CORP_CAPABILITIES,
  missingScopes: [],
  roles: [],
  readFailed: false,
  retry: () => {},
});

import { IDLE_SYNC_STATUS } from '@/sync/statusFixtures';
import { stubViewport } from '@/test/viewport';
vi.mock('@/sync', () => ({
  getSyncStatus: () => IDLE_SYNC_STATUS,
  subscribeSyncStatus: () => () => {},
}));
vi.mock('@/features/corp/moons/moonsNavAttention', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/corp/moons/moonsNavAttention')>()),
  useMoonsNavAttention: vi.fn(),
}));
vi.mock('./routeWarm', () => ({ warmRoute: vi.fn() }));
vi.mock('./syncStatus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./syncStatus')>()),
  isSyncConfigured: () => false,
}));
vi.mock('@/features/commandPalette/CommandPaletteHost', () => ({
  CommandPaletteHost: () => null,
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<div>page</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

const rail = () => screen.getByRole('navigation', { name: 'Main navigation' });

function setPhone(phone: boolean) {
  stubViewport((query) => query === '(min-width: 48rem)' && !phone);
}

beforeEach(async () => {
  vi.mocked(useCorpAccess).mockReturnValue({
    state: 'none',
    capabilities: NO_CORP_CAPABILITIES,
    missingScopes: [],
    roles: [],
    readFailed: false,
    retry: () => {},
  });
  vi.mocked(useMoonsNavAttention).mockReturnValue(false);
  setPhone(false);
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  useMobileTabs.setState({ value: DEFAULT_MOBILE_TABS, hydrated: true });
  useHiddenNav.setState({ value: [], hydrated: true });
  useNavColors.setState({ value: {}, hydrated: true });
  useRecentNav.setState({ value: [], hydrated: true });
  useCommandPalette.setState({ open: false });
  useHintCounts.setState({ value: {}, hydrated: true });
  resetSessionHints();
  await db.settings.clear();
});

const CORP_ALL = {
  ...NO_CORP_CAPABILITIES,
  canReadWallet: true,
  canReadMiningLedger: true,
};

async function asOfficer() {
  vi.mocked(useCorpAccess).mockReturnValue({
    state: 'ready',
    capabilities: CORP_ALL,
    missingScopes: [],
    roles: ['Director'],
    readFailed: false,
    retry: () => {},
  });
  await db.characters.put({
    characterId: 42,
    name: 'Pilot',
    ownerHash: 'h',
    addedAt: 0,
    corporationId: 98000001,
  });
  useActiveCharacter.setState({ activeCharacterId: 42, hydrated: true });
}

const side = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Rail pages' })).getByRole('button', { name });
const railLink = (name: string) => within(rail()).queryByRole('link', { name });

describe('the rail', () => {
  it('shows the permitted Corp pages alone on a Corp page, and no pilot pages', async () => {
    await asOfficer();
    renderAt('/corp/wallet');

    await within(rail()).findByRole('link', { name: 'Corp Wallet' });
    expect(railLink('Corp Wallet')).toHaveAttribute('aria-current', 'page');
    expect(railLink('Corp Board')).not.toHaveAttribute('aria-current');
    expect(railLink('Corp Assets')).not.toBeInTheDocument();
    expect(railLink('Skills')).not.toBeInTheDocument();
    expect(side(/^Corp/)).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows pilot pages alone elsewhere, and swaps lists from the switch without navigating', async () => {
    await asOfficer();
    const user = userEvent.setup();
    renderAt('/market/appraisal');

    await waitFor(() => expect(side(/^Pilot/)).toHaveAttribute('aria-pressed', 'true'));
    expect(railLink('Corp Wallet')).not.toBeInTheDocument();

    await user.click(side(/^Corp/));
    expect(railLink('Corp Wallet')).toBeInTheDocument();
    expect(railLink('Market')).not.toBeInTheDocument();

    await user.click(side(/^Pilot/));
    expect(railLink('Market')).toHaveAttribute('aria-current', 'page');
  });

  it('stays on the Corp side through Settings, and follows the next page that has a side', async () => {
    await asOfficer();
    const user = userEvent.setup();
    renderAt('/corp/wallet');
    await within(rail()).findByRole('link', { name: 'Corp Wallet' });

    await user.click(screen.getByRole('link', { name: 'Settings' }));
    expect(railLink('Corp Wallet')).toBeInTheDocument();

    await user.click(side(/^Pilot/));
    await user.click(within(rail()).getByRole('link', { name: 'Skills' }));
    expect(side(/^Pilot/)).toHaveAttribute('aria-pressed', 'true');
  });

  it('dots the side not shown when one of its pages needs attention', async () => {
    await asOfficer();
    vi.mocked(useMoonsNavAttention).mockReturnValue(true);
    const user = userEvent.setup();
    renderAt('/overview');

    const corp = await screen.findByRole('button', { name: 'Corp, needs attention' });
    await user.click(corp);
    expect(screen.queryByRole('button', { name: 'Corp, needs attention' })).not.toBeInTheDocument();
    expect(side(/^Pilot/)).toHaveAccessibleName('Pilot');
  });

  it('stays on the side shown after Done, rather than jumping back on the next Customize', async () => {
    await asOfficer();
    useHiddenNav.setState({ value: ['/corp', '/corp/moons'] });
    const user = userEvent.setup();
    renderAt('/overview');
    await waitFor(() => expect(side(/^Corp/)).toBeInTheDocument());

    await user.click(side(/^Corp/));
    await user.click(screen.getByRole('button', { name: 'Customize' }));
    await user.click(screen.getByRole('button', { name: 'Show Corp Wallet in navigation' }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Customize' }));
    expect(screen.getByRole('button', { name: 'Show Mining in navigation' })).toBeInTheDocument();
  });

  it('opens Customize on the side shown after leaving a hidden Corp page', async () => {
    await asOfficer();
    useHiddenNav.setState({ value: ['/corp', '/corp/wallet', '/corp/moons'] });
    const user = userEvent.setup();
    renderAt('/corp/wallet');
    await waitFor(() => expect(side(/^Corp/)).toHaveAttribute('aria-pressed', 'true'));

    await user.click(screen.getByRole('link', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Customize' }));
    expect(screen.getByRole('button', { name: 'Show Mining in navigation' })).toBeInTheDocument();
  });

  it('offers no switch without Corp Access', () => {
    renderAt('/overview');
    expect(screen.queryByRole('group', { name: 'Rail pages' })).not.toBeInTheDocument();
    expect(railLink('Skills')).toBeInTheDocument();
  });

  it('customizes whichever side is showing', async () => {
    await asOfficer();
    const user = userEvent.setup();
    renderAt('/corp/wallet');
    await within(rail()).findByRole('link', { name: 'Corp Wallet' });

    await user.click(within(rail()).getByRole('button', { name: 'Customize' }));
    await user.click(within(rail()).getByRole('button', { name: 'Show Moons in navigation' }));
    await waitFor(() => expect(useHiddenNav.getState().value).toEqual(['/corp/moons']));
    expect(within(rail()).getByRole('button', { name: 'Color for Moons' })).toBeInTheDocument();

    await user.click(side(/^Pilot/));
    expect(
      within(rail()).getByRole('button', { name: 'Show Mining in navigation' })
    ).toBeInTheDocument();
  });

  it('drops the switch once every Corp page is hidden, and Customize brings it back', async () => {
    await asOfficer();
    useHiddenNav.setState({ value: ['/corp', '/corp/wallet', '/corp/moons'] });
    const user = userEvent.setup();
    renderAt('/overview');
    await waitFor(() => expect(railLink('Skills')).toBeInTheDocument());
    expect(screen.queryByRole('group', { name: 'Rail pages' })).not.toBeInTheDocument();

    await user.click(within(rail()).getByRole('button', { name: 'Customize' }));
    await user.click(side(/^Corp/));
    expect(
      within(rail()).getByRole('button', { name: 'Show Corp Wallet in navigation' })
    ).toBeInTheDocument();
  });

  it('lists no views under any page', () => {
    renderAt('/market/appraisal');
    expect(within(rail()).queryByRole('link', { name: 'Appraisal' })).not.toBeInTheDocument();
    expect(within(rail()).queryByRole('button', { name: /views/ })).not.toBeInTheDocument();
    expect(railLink('Market')).toHaveAttribute('aria-current', 'page');
  });

  function stubRailGeometry(isBelow: (el: Element) => boolean) {
    const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
    const geometry = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.tagName === 'NAV') return rect(0, 100);
        return isBelow(this) ? rect(300, 320) : rect(10, 20);
      });
    const scrolled = vi.fn();
    Element.prototype.scrollBy = scrolled;
    const restore = () => {
      geometry.mockRestore();
      delete (Element.prototype as Partial<Element>).scrollBy;
    };
    return { scrolled, restore };
  }

  it('scrolls the rail itself to the current page, so the first Tab still reaches the skip link', () => {
    const { scrolled, restore } = stubRailGeometry(
      (el) => el.getAttribute('aria-current') === 'page'
    );
    try {
      renderAt('/wallet/lp-store/1000125');
      expect(scrolled).toHaveBeenCalledWith({ top: 220 });
      expect(scrolled.mock.contexts).toContain(rail());
    } finally {
      restore();
    }
  });

  it('keeps the current page in sight while the rail fills in, until the pilot touches it', async () => {
    const { scrolled, restore } = stubRailGeometry(
      (el) => el.getAttribute('aria-current') === 'page'
    );
    try {
      renderAt('/wallet/journal');
      scrolled.mockClear();
      act(() => void rail().append(document.createElement('div')));
      await waitFor(() => expect(scrolled).toHaveBeenCalledWith({ top: 220 }));

      rail().dispatchEvent(new Event('pointerdown'));
      scrolled.mockClear();
      await act(async () => void rail().append(document.createElement('div')));
      expect(scrolled).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it('opens the command palette from the Go to button, which shows the chord', async () => {
    const user = userEvent.setup();
    renderAt('/overview');

    const goTo = screen.getByRole('button', { name: /go to/i });
    expect(goTo).toHaveTextContent(/ctrl k|⌘k/i);
    await user.click(goTo);
    expect(useCommandPalette.getState().open).toBe(true);
  });

  it('tags Go to as New until the palette is first opened, then never again', async () => {
    const user = userEvent.setup();
    const { unmount } = renderAt('/overview');
    const goTo = screen.getByRole('button', { name: /go to/i });
    expect(goTo).toHaveTextContent('New');

    await user.click(goTo);
    expect(goTo).not.toHaveTextContent('New');
    expect(hintSeenCount(useHintCounts.getState().value, 'goTo')).toBe(1);

    unmount();
    resetSessionHints();
    renderAt('/overview');
    expect(screen.getByRole('button', { name: /go to/i })).not.toHaveTextContent('New');
  });

  it('clears the New tag when the chord opens the palette instead', async () => {
    renderAt('/overview');
    expect(screen.getByRole('button', { name: /go to/i })).toHaveTextContent('New');
    act(() => useCommandPalette.getState().show());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /go to/i })).not.toHaveTextContent('New')
    );
  });

  it('leaves the New tag off a phone and off a session that already showed it', () => {
    setPhone(true);
    const { unmount } = renderAt('/overview');
    expect(useHintCounts.getState().value).toEqual({});
    unmount();

    setPhone(false);
    expect(claimSessionHint('goTo:x')).toBe(true);
    renderAt('/overview');
    expect(screen.getByRole('button', { name: /go to/i })).not.toHaveTextContent('New');
  });

  it('leaves out what the pilot hid, unless it is where they are', () => {
    useHiddenNav.setState({ value: ['/mining', '/planetary-industry', '/market/hauling'] });
    renderAt('/planetary-industry');

    expect(within(rail()).queryByRole('link', { name: 'Mining' })).not.toBeInTheDocument();
    expect(within(rail()).getByRole('link', { name: 'PI' })).toBeInTheDocument();
    expect(within(rail()).queryByRole('button', { name: /more page/ })).not.toBeInTheDocument();
  });

  it('groups the rail’s pages under their labels', () => {
    renderAt('/overview');

    const economy = within(rail()).getByRole('group', { name: /economy/i });
    expect(within(economy).getByRole('link', { name: 'Market' })).toBeInTheDocument();
  });

  it('leaves a hidden list’s pages off the rail, with no "more pages" row', () => {
    useHiddenNav.setState({ value: ['/mining', '/planetary-industry', '/contracts', '/mail'] });
    renderAt('/overview');

    for (const name of ['Mining', 'PI', 'Contracts', 'Mail']) {
      expect(within(rail()).queryByRole('link', { name })).not.toBeInTheDocument();
    }
    for (const name of ['Skills', 'Industry', 'Ships', 'Market', 'Assets', 'Wallet', 'Travel']) {
      expect(within(rail()).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(within(rail()).queryByRole('button', { name: /more pages/ })).not.toBeInTheDocument();
  });

  it('shows every page on the rail by default', () => {
    useHiddenNav.setState({ value: useHiddenNav.getInitialState().value });
    renderAt('/overview');

    for (const name of ['Mining', 'PI', 'Contracts', 'Mail', 'Skills', 'Market', 'Travel']) {
      expect(within(rail()).getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('hides and shows pages from the rail editor, and never offers to hide Corporation or Settings', async () => {
    const user = userEvent.setup();
    renderAt('/overview');

    await user.click(within(rail()).getByRole('button', { name: 'Customize' }));
    const mining = within(rail()).getByRole('button', { name: 'Show Mining in navigation' });
    expect(mining).toHaveAttribute('aria-pressed', 'true');
    await user.click(mining);
    await waitFor(() => expect(useHiddenNav.getState().value).toEqual(['/mining']));
    expect(
      within(rail()).getByRole('button', { name: 'Show Mining in navigation' })
    ).toHaveAttribute('aria-pressed', 'false');
    const miningLink = within(rail()).getByRole('link', { name: /mining/i });
    expect(miningLink).toHaveClass('line-through');
    expect(miningLink.className).not.toMatch(/opacity-/);
    expect(miningLink.parentElement?.className).not.toMatch(/opacity-/);
    await user.click(within(rail()).getByRole('button', { name: 'Show Mining in navigation' }));
    await waitFor(() => expect(useHiddenNav.getState().value).toEqual([]));
    expect(
      screen.queryByRole('button', { name: 'Show Settings in navigation' })
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(
      within(rail()).queryByRole('button', { name: 'Show Overview in navigation' })
    ).not.toBeInTheDocument();
  });

  it('colors a page icon from the rail editor, and only while the page is not the current one', async () => {
    const user = userEvent.setup();
    renderAt('/overview');

    await user.click(within(rail()).getByRole('button', { name: 'Customize' }));
    await user.click(within(rail()).getByRole('button', { name: 'Color for Mining' }));
    await user.click(await screen.findByRole('radio', { name: 'Teal' }));
    await waitFor(() => expect(useNavColors.getState().value).toEqual({ '/mining': 'teal' }));
    await user.keyboard('{Escape}');

    const icon = (name: string) => within(rail()).getByRole('link', { name }).querySelector('svg');
    expect(icon('Mining')).toHaveClass('text-kind-planet-extraction');
    expect(icon('Skills')).not.toHaveClass('text-kind-planet-extraction');

    await user.click(within(rail()).getByRole('button', { name: 'Color for Mining' }));
    await user.click(await screen.findByRole('radio', { name: 'No color' }));
    await waitFor(() => expect(useNavColors.getState().value).toEqual({}));
  });

  it('keeps the current page on its accent, whatever color it was given', async () => {
    useNavColors.setState({ value: { '/overview': 'pink' }, hydrated: true });
    renderAt('/overview');
    const link = within(rail()).getByRole('link', { name: 'Overview' });
    expect(link.querySelector('svg')).not.toHaveClass('text-kind-contract-expiry');
  });

  it('hands focus to Done after Customize and back after Done, rather than dropping it to the page', async () => {
    const user = userEvent.setup();
    renderAt('/overview');

    await user.click(within(rail()).getByRole('button', { name: 'Customize' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Done' })).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() =>
      expect(within(rail()).getByRole('button', { name: 'Customize' })).toHaveFocus()
    );
  });
});

describe('the More sheet', () => {
  async function openSheet() {
    const user = userEvent.setup();
    const nav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    await user.click(within(nav).getByRole('button', { name: 'More' }));
    return { user, sheet: screen.getByRole('dialog', { name: 'More' }) };
  }

  it('lists pages as tiles, not their views', async () => {
    setPhone(true);
    renderAt('/overview');
    const { sheet } = await openSheet();

    expect(within(sheet).getByRole('link', { name: 'Wallet' })).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: 'Travel' })).toBeInTheDocument();
    expect(within(sheet).queryByRole('link', { name: 'Appraisal' })).not.toBeInTheDocument();
  });

  it('leaves hidden pages out of the sheet, with no fold row', async () => {
    setPhone(true);
    useHiddenNav.setState({ value: ['/mining', '/calendar'] });
    renderAt('/overview');
    const { sheet } = await openSheet();

    expect(within(sheet).queryByRole('link', { name: 'Mining' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: /hidden:/ })).not.toBeInTheDocument();
  });

  it('shows recent views other than the current one', async () => {
    setPhone(true);
    useRecentNav.setState({ value: ['/overview', '/market/appraisal', '/travel/pilot'] });
    renderAt('/overview');
    const { sheet } = await openSheet();

    const recent = within(sheet).getByRole('region', { name: 'Recent' });
    expect(within(recent).getByRole('link', { name: /Market › Appraisal/ })).toHaveAttribute(
      'href',
      '/market/appraisal'
    );
    expect(within(recent).queryByRole('link', { name: /^Overview$/ })).not.toBeInTheDocument();
  });

  it('closes itself and opens the command palette from its search field', async () => {
    setPhone(true);
    renderAt('/overview');
    const { user, sheet } = await openSheet();

    await user.click(within(sheet).getByRole('button', { name: /search pages, items, pilots/i }));
    await waitFor(() => expect(useCommandPalette.getState().open).toBe(true));
    expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument();
  });
});

describe('the Recent row', () => {
  it('records each view visited', async () => {
    renderAt('/market/appraisal');
    await waitFor(() => expect(useRecentNav.getState().value[0]).toBe('/market/appraisal'));
  });

  it('keeps the stored history when the first visit lands before the store has loaded', async () => {
    await db.settings.put({ key: 'navRecent', value: ['/travel/pilot', '/assets'] });
    useRecentNav.setState({ value: [], hydrated: false });
    renderAt('/market/appraisal');
    await waitFor(() =>
      expect(useRecentNav.getState().value).toEqual([
        '/market/appraisal',
        '/travel/pilot',
        '/assets',
      ])
    );
  });
});

describe('the More sheet editor', () => {
  it('colors a page from the sheet', async () => {
    setPhone(true);
    renderAt('/overview');
    const user = userEvent.setup();
    const nav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    await user.click(within(nav).getByRole('button', { name: 'More' }));
    const sheet = screen.getByRole('dialog', { name: 'More' });
    await user.click(within(sheet).getByRole('button', { name: /hide or color pages/i }));

    await user.click(within(sheet).getByRole('button', { name: 'Color for Mining' }));
    await user.click(await screen.findByRole('radio', { name: 'Pink' }));
    await waitFor(() => expect(useNavColors.getState().value).toEqual({ '/mining': 'pink' }));
  });

  it('hides and shows pages on a phone too', async () => {
    setPhone(true);
    renderAt('/overview');
    const user = userEvent.setup();
    const nav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    await user.click(within(nav).getByRole('button', { name: 'More' }));
    const sheet = screen.getByRole('dialog', { name: 'More' });

    await user.click(within(sheet).getByRole('button', { name: /hide or color pages/i }));
    await user.click(within(sheet).getByRole('button', { name: 'Show Mining in navigation' }));
    await waitFor(() => expect(useHiddenNav.getState().value).toEqual(['/mining']));
    const tile = within(sheet).getByRole('link', { name: /mining/i }).parentElement!;
    expect(tile.className).not.toMatch(/opacity-/);
    expect(tile.querySelector(':scope > svg')).toBeNull();
  });
});
