import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DesignReport, SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import type { ParagonDesign, ParagonIndex } from '../paragonHub';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { ShipHologram } from './ShipHologram';

const RIFTER = 587;
const setSkin = vi.fn();
const setDesign = vi.fn<(design: unknown) => Promise<DesignReport | null>>();
const designReport = vi.fn<() => Promise<DesignReport | null>>();
const show = vi.fn();
const skinsFor = vi.fn<() => Promise<SkinChoice[]>>();
const loadParagonIndex = vi.fn<() => Promise<ParagonIndex | null>>();
const loadParagonShip = vi.fn<(typeId: number) => Promise<ParagonDesign[] | null>>();

vi.mock('./hologramRuntime', () => ({
  loadHologram: () =>
    Promise.resolve({
      show,
      skinsFor,
      hasWarp: () => Promise.resolve(false),
      hasSiege: () => Promise.resolve(false),
      hasDirt: () => Promise.resolve(false),
      modulesFor: () => Promise.resolve([]),
      logosFor: () => Promise.resolve({ corporation: true, alliance: true }),
    }),
  loadShipLookScale: () => Promise.reject(new Error('none')),
}));
vi.mock('../paragonHub', () => ({
  loadParagonIndex: () => loadParagonIndex(),
  loadParagonShip: (typeId: number) => loadParagonShip(typeId),
}));
vi.mock('@/features/travel/pilotLookup', () => ({
  loadPilotProfile: () => Promise.resolve({ corporationId: 11, allianceId: 22 }),
}));
vi.mock('@/features/market/plexPrice', () => ({ usePlexPrice: () => null }));
vi.mock('@/sde/loadSde', () => ({
  loadShipTree: () => Promise.resolve({ ships: [] }),
  loadSkinSwatches: () => Promise.resolve({}),
  loadSkinrColors: () => Promise.resolve({ 1: '#111111' }),
  loadHullColors: () => Promise.resolve({ 587: '#66462e' }),
}));

const design = (name: string, amount = 100, line: string | null = null): ParagonDesign => ({
  id: `id-${name}`,
  name,
  line,
  tier: 1,
  creatorId: 1,
  design: {
    ship_type_id: RIFTER,
    layout: {
      slots: [{ id: 1, configuration: { nanocoating: { id: 1 } } }],
      pattern_blend_mode: 'normal',
    },
  },
  listings: [
    {
      price: { currency: 'plex', amount },
      expires: Date.now() + 30 * DAY_MS,
      quantity: 1,
      sellerId: 1,
    },
  ],
});
const WRAITH = design('Blood Wraith', 250);
const NEON = design('Neon', 64);

const sells = (designs: ParagonDesign[]) => {
  loadParagonIndex.mockResolvedValue({
    updatedAt: Date.now(),
    ships: new Map([[RIFTER, designs.length]]),
  });
  loadParagonShip.mockResolvedValue(designs);
};

beforeEach(() => {
  vi.stubGlobal('WebGL2RenderingContext', class {});
  for (const mock of [setSkin, setDesign, designReport, show, loadParagonIndex, loadParagonShip])
    mock.mockReset();
  setSkin.mockResolvedValue(undefined);
  setDesign.mockResolvedValue({ result: 'drawn' });
  designReport.mockResolvedValue({ result: 'drawn' });
  skinsFor.mockResolvedValue([{ skinId: 1, name: 'Quafe', materialSetId: 101 }]);
  const quiet = () => undefined;
  show.mockResolvedValue({
    setSkin,
    setDesign,
    designReport,
    setExpanded: quiet,
    setPadding: quiet,
    setEmblems: quiet,
    setHighSlots: quiet,
    setSubsystems: quiet,
    setActive: quiet,
    setSun: quiet,
    setDirt: quiet,
    setBackground: quiet,
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useActiveCharacter.setState({ activeCharacterId: null });
  localStorage.clear();
});

const openAppearance = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
const openHub = async () => {
  await openAppearance();
  fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.hub.count' }));
};
const pick = async (name: RegExp) => fireEvent.click(await screen.findByRole('radio', { name }));

describe('Paragon Hub designs in the SKIN panel', () => {
  it('reads nothing until the panel opens, and the designs only when they are asked for', async () => {
    sells([WRAITH]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await screen.findByRole('button', { name: 'fittings.ring.appearance' });
    expect(loadParagonIndex).not.toHaveBeenCalled();
    await openHub();
    expect(await screen.findByRole('radio', { name: /Blood Wraith/ })).not.toBeChecked();
    expect(loadParagonShip).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the hub cannot be read or is stale', null],
    ['nothing is on sale for the ship', { updatedAt: 0, ships: new Map([[588, 2]]) }],
  ])('offers no switch when %s', async (_, index) => {
    loadParagonIndex.mockResolvedValue(index);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openAppearance();
    await waitFor(() => expect(loadParagonIndex).toHaveBeenCalled());
    expect(await screen.findByRole('radio', { name: 'Quafe' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'fittings.ring.hub.source' })).toBeNull();
    expect(loadParagonShip).not.toHaveBeenCalled();
  });

  it('keeps the logos switch in the panel’s title line on both sides', async () => {
    sells([WRAITH]);
    useActiveCharacter.setState({ activeCharacterId: 9 });
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
    fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.shipSkin' }));
    const alliance = await screen.findByRole('button', { name: 'fittings.ring.showAllianceLogo' });
    fireEvent.click(alliance);
    fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.hub.count' }));
    expect(alliance).toBeInTheDocument();
    expect(alliance).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'fittings.ring.showCorporationLogo' })
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('puts a picked design on the ship as a preview, and saves nothing', async () => {
    sells([WRAITH]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await pick(/Blood Wraith/);
    expect(setDesign).toHaveBeenLastCalledWith(WRAITH.design);
    expect(screen.getByRole('radio', { name: /Blood Wraith/ })).toBeChecked();
    expect(screen.getByText('fittings.ring.hub.previewOnly')).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });

  it('returns to the saved SKIN from the first tile, and to any SKIN from the other side', async () => {
    localStorage.setItem(`shipSkin.${RIFTER}`, '101');
    sells([WRAITH]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await pick(/Blood Wraith/);
    await pick(/Quafe/);
    expect(setSkin).toHaveBeenLastCalledWith(101);
    await pick(/Blood Wraith/);
    fireEvent.click(screen.getByRole('button', { name: 'fittings.ring.hub.game' }));
    for (const radio of screen.getAllByRole('radio', { name: /Quafe|defaultSkin/ }))
      expect(radio).not.toBeChecked();
    await pick(/defaultSkin/);
    expect(setSkin).toHaveBeenLastCalledWith(null);
  });

  it('keeps the design when the view is drawn again, and drops it with the ship', async () => {
    sells([WRAITH]);
    const { rerender } = render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await pick(/Blood Wraith/);
    rerender(<ShipHologram typeId={RIFTER} name="Rifter" compact />);
    await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
    expect(show.mock.calls[1]![2].design).toBe(WRAITH.design);
    rerender(<ShipHologram typeId={588} name="Reaper" />);
    await waitFor(() => expect(show).toHaveBeenCalledTimes(3));
    rerender(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await waitFor(() => expect(show).toHaveBeenCalledTimes(4));
    expect(show.mock.calls[3]![2].design).toBeNull();
  });

  it('stays on the designs after going back to the saved SKIN in a reopened panel', async () => {
    sells([WRAITH]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await pick(/Blood Wraith/);
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    await openAppearance();
    await pick(/defaultSkin/);
    expect(screen.getByRole('radio', { name: /Blood Wraith/ })).not.toBeChecked();
  });

  it('waits for the SKIN list before it offers designs', async () => {
    sells([WRAITH]);
    let listed: (skins: SkinChoice[]) => void = () => undefined;
    skinsFor.mockReturnValue(new Promise((resolve) => (listed = resolve)));
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openAppearance();
    expect(loadParagonIndex).not.toHaveBeenCalled();
    await act(async () => listed([{ skinId: 1, name: 'Quafe', materialSetId: 101 }]));
    await screen.findByRole('button', { name: 'fittings.ring.hub.count' });
    expect(loadParagonShip).not.toHaveBeenCalled();
  });

  it('takes a design off the list when its listing ends, and says so of the one on the ship', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const ending = (name: string) => {
      const item = design(name);
      return { ...item, listings: [{ ...item.listings[0]!, expires: Date.now() + MINUTE_MS }] };
    };
    sells([ending('Last Call')]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await pick(/Last Call/);
    expect(screen.queryByText('fittings.ring.hub.ended')).toBeNull();
    act(() => vi.advanceTimersByTime(2 * MINUTE_MS));
    expect(screen.getByText('fittings.ring.hub.ended')).toBeInTheDocument();
    expect(screen.getByText('fittings.ring.hub.empty')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Last Call/ })).toBeNull();
    expect(screen.queryByText('fittings.ring.hub.previewOnly')).toBeNull();
    expect(setDesign).toHaveBeenCalledTimes(1);
  });

  it('puts on a design picked while the ship was being drawn again', async () => {
    sells([WRAITH]);
    const { rerender } = render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await screen.findByRole('radio', { name: /Blood Wraith/ });
    const drawn = await show.mock.results[0]!.value;
    let finish: (ship: unknown) => void = () => undefined;
    show.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    rerender(<ShipHologram typeId={RIFTER} name="Rifter" compact />);
    await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
    await pick(/Blood Wraith/);
    expect(setDesign).not.toHaveBeenCalled();
    finish(drawn);
    await waitFor(() => expect(setDesign).toHaveBeenCalledWith(WRAITH.design));
  });

  it('says when a design did not load, and tries it again', async () => {
    sells([WRAITH]);
    setDesign.mockResolvedValueOnce({ result: 'refused', reason: 'unavailable' });
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await pick(/Blood Wraith/);
    expect(await screen.findByText('fittings.ring.hub.problem.failed')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(setDesign).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('group', { name: 'Blood Wraith' })).toHaveFocus();
    await waitFor(() => expect(screen.queryByText('fittings.ring.hub.problem.failed')).toBeNull());
  });

  it('says when a design cannot be shown, with nothing to retry', async () => {
    sells([WRAITH]);
    setDesign.mockResolvedValue({ result: 'refused', reason: 'malformed' });
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await pick(/Blood Wraith/);
    expect(await screen.findByText('fittings.ring.hub.problem.unreadable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'common.retry' })).toBeNull();
  });

  it('offers a retry when the designs cannot be read', async () => {
    sells([WRAITH]);
    loadParagonShip.mockResolvedValueOnce(null);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    fireEvent.click(await screen.findByRole('button', { name: 'common.retry' }));
    expect(await screen.findByRole('radio', { name: /Blood Wraith/ })).toBeInTheDocument();
  });

  it('searches a long list by name or line, and shows a short one without controls', async () => {
    sells([WRAITH, NEON]);
    const { unmount } = render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    await screen.findByRole('radio', { name: /Neon/ });
    expect(screen.queryByRole('searchbox')).toBeNull();
    unmount();
    sells([
      design('Alpha', 1, 'IBRB'),
      ...Array.from({ length: 9 }, (_, i) => design(`Paint ${i}`)),
    ]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'ibrb' } });
    expect(screen.getAllByRole('radio', { name: /PLEX|hub/ })).toHaveLength(1);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(screen.getByText('fittings.ring.hub.noMatch')).toBeInTheDocument();
  });

  it("shows a player's text as text, and names a design that has none", async () => {
    sells([design('<img src=x onerror=alert(1)>'), design('')]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await openHub();
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
    await pick(/hub.unnamed/);
    expect(screen.getByRole('button', { name: /shipSkin.*hub.unnamed/ })).toBeInTheDocument();
  });
});

describe('the SKIN button in the full window', () => {
  const expand = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
    await screen.findByRole('button', { name: 'fittings.ring.view.scene' });
  };
  const skinButton = { name: 'fittings.ring.shipSkin' };

  it('is there for a ship with no SKINs of its own when players sell designs for it', async () => {
    skinsFor.mockResolvedValue([]);
    sells([WRAITH]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
    expect(loadParagonIndex).not.toHaveBeenCalled();
    await expand();
    fireEvent.click(await screen.findByRole('button', skinButton));
    await pick(/Blood Wraith/);
    expect(setDesign).toHaveBeenLastCalledWith(WRAITH.design);
  });

  it('is there for a ship with no SKINs that can show the pilot’s logos', async () => {
    skinsFor.mockResolvedValue([]);
    loadParagonIndex.mockResolvedValue(null);
    useActiveCharacter.setState({ activeCharacterId: 9 });
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await expand();
    fireEvent.click(await screen.findByRole('button', skinButton));
    expect(
      await screen.findByRole('button', { name: 'fittings.ring.showCorporationLogo' })
    ).toBeInTheDocument();
  });

  it('is not there when nobody does', async () => {
    skinsFor.mockResolvedValue([]);
    loadParagonIndex.mockResolvedValue({ updatedAt: 0, ships: new Map() });
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await expand();
    await waitFor(() => expect(loadParagonIndex).toHaveBeenCalled());
    expect(screen.queryByRole('button', skinButton)).toBeNull();
  });

  it('does not read the hub to show itself for a ship with SKINs', async () => {
    sells([WRAITH]);
    render(<ShipHologram typeId={RIFTER} name="Rifter" />);
    await expand();
    await screen.findByRole('button', skinButton);
    fireEvent.click(screen.getByRole('button', { name: 'fittings.ring.view.scene' }));
    await screen.findByRole('radiogroup', { name: 'fittings.ring.background' });
    expect(loadParagonIndex).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', skinButton));
    await waitFor(() => expect(loadParagonIndex).toHaveBeenCalled());
  });
});
