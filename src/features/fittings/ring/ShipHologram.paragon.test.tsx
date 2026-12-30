import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DesignReport, SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { DAY_MS } from '@/lib/age';
import type { ParagonDesign, ParagonIndex } from '../paragonHub';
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
    }),
  loadShipLookScale: () => Promise.reject(new Error('none')),
}));
vi.mock('../paragonHub', () => ({
  loadParagonIndex: () => loadParagonIndex(),
  loadParagonShip: (typeId: number) => loadParagonShip(typeId),
}));
vi.mock('@/features/market/plexPrice', () => ({ usePlexPrice: () => null }));
vi.mock('@/sde/loadSde', () => ({
  loadShipTree: () => Promise.resolve({ ships: [] }),
  loadSkinSwatches: () => Promise.resolve({}),
  loadSkinrColors: () => Promise.resolve({ 1: '#111111' }),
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
  vi.unstubAllGlobals();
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
    expect(screen.getByText('fittings.ring.hub.unnamed')).toBeInTheDocument();
  });
});
