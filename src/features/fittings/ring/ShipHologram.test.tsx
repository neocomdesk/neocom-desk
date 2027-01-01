import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ModuleGroup, SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { ShipHologram } from './ShipHologram';
import { useShipModel } from '@/lib/shipModel';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import { fakeMediaQueryList, stubViewport } from '@/test/viewport';

const show = vi.fn();
const setStance = vi.fn();
const setExpanded = vi.fn();
const setPadding = vi.fn();
const setWarp = vi.fn();
const setSiege = vi.fn();
const setEmblems = vi.fn();
const loadPilotProfile = vi.fn();
const setHighSlots = vi.fn();
const setSubsystems = vi.fn(() => Promise.resolve());
const setSkin = vi.fn();
const setBackground = vi.fn();
const setActive = vi.fn();
const setSun = vi.fn();
const setDirt = vi.fn();
const modulesFor = vi.fn(() => Promise.resolve<ModuleGroup[]>([]));
const hasDirt = vi.fn(() => Promise.resolve(false));
const BOTH = { corporation: true, alliance: true };
const logosFor = vi.fn(() => Promise.resolve(BOTH));
const capture = vi.fn();
const downloadBlob = vi.fn();
const hasWarp = vi.fn(() => Promise.resolve(false));
const skinsFor = vi.fn(() => Promise.resolve<SkinChoice[]>([]));
const hasSiege = vi.fn(() => Promise.resolve(false));
vi.mock('./hologramRuntime', () => ({
  loadHologram: () =>
    Promise.resolve({ show, hasWarp, skinsFor, hasSiege, hasDirt, modulesFor, logosFor }),
  loadShipLookScale: () =>
    Promise.resolve({
      sun: { direction: 320, height: 33 },
      dirt: { cleanest: -2, usual: 0, dirtiest: 0.7 },
    }),
}));
vi.mock('@/features/travel/pilotLookup', () => ({
  loadPilotProfile: (id: number) => loadPilotProfile(id),
}));
vi.mock('@/lib/download', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/download')>()),
  downloadBlob: (...args: unknown[]) => downloadBlob(...args),
}));
const SHIP_TREE = {
  ships: [
    { typeID: 587, factionID: 500002 },
    { typeID: 641, factionID: 500004 },
    { typeID: 17480, factionID: 500014 },
  ],
};
const loadShipTree = vi.fn(() => Promise.resolve(SHIP_TREE));
vi.mock('../skinOfferSources', () => ({
  loadSkinOffers: () => Promise.resolve({ offers: [], incomplete: false }),
}));
vi.mock('@/sde/loadSde', () => ({
  loadShipTree: () => loadShipTree(),
  loadSkinSwatches: () => Promise.resolve({ 101: ['#111111', '#222222', '#333333', '#444444'] }),
}));

afterEach(() => {
  show.mockReset();
  setStance.mockReset();
  setExpanded.mockReset();
  setPadding.mockReset();
  setWarp.mockReset();
  setSiege.mockReset();
  setEmblems.mockReset();
  setEmblems.mockResolvedValue(undefined);
  loadPilotProfile.mockReset();
  useActiveCharacter.setState({ activeCharacterId: null });
  setHighSlots.mockReset();
  setSubsystems.mockReset();
  setSubsystems.mockResolvedValue(undefined);
  setSkin.mockReset();
  setSkin.mockResolvedValue(undefined);
  setBackground.mockReset();
  setBackground.mockResolvedValue(undefined);
  capture.mockReset();
  downloadBlob.mockReset();
  hasWarp.mockReset();
  hasWarp.mockResolvedValue(false);
  skinsFor.mockReset();
  skinsFor.mockResolvedValue([]);
  setActive.mockReset();
  setSun.mockReset();
  setDirt.mockReset();
  modulesFor.mockReset();
  modulesFor.mockResolvedValue([]);
  hasDirt.mockReset();
  hasDirt.mockResolvedValue(false);
  logosFor.mockReset();
  logosFor.mockResolvedValue(BOTH);
  hasSiege.mockReset();
  hasSiege.mockResolvedValue(false);
  loadShipTree.mockReset();
  loadShipTree.mockResolvedValue(SHIP_TREE);
  vi.restoreAllMocks();
  localStorage.clear();
  useShipModel.setState({ value: 'animated' });
});

function shows() {
  show.mockResolvedValue({
    setStance,
    setExpanded,
    setPadding,
    setWarp,
    setSiege,
    setEmblems,
    setHighSlots,
    setSubsystems,
    setActive,
    setSun,
    setDirt,
    setSkin,
    setBackground,
    capture,
  });
}

const MEGATHRON_SKINS: SkinChoice[] = [
  { skinId: 1, name: 'Federal Police', materialSetId: 101 },
  { skinId: 2, name: 'Quafe', materialSetId: 102 },
];

type ShowCall = [HTMLCanvasElement, number, { signal: AbortSignal } & Record<string, unknown>];

function posterOf(container: HTMLElement) {
  return container.querySelector('img')?.getAttribute('src');
}

describe('ShipHologram', () => {
  it("shows CCP's render where the browser has no WebGL 2", () => {
    const { container } = render(<ShipHologram typeId={587} name="Rifter" />);
    expect(posterOf(container)).toContain('images.evetech.net/types/587/render');
    expect(show).not.toHaveBeenCalled();
  });

  describe('with WebGL 2', () => {
    it('asks for a still ship when the setting says so', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      await useShipModel.getState().setValue('still');
      render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].still).toBe(true);
    });

    it('keeps full screen open with a message when the ship cannot load from off', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      show.mockRejectedValue(new Error('offline'));
      await useShipModel.getState().setValue('off');
      render(<ShipHologram typeId={587} name="Rifter" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      const dialog = within(await screen.findByRole('dialog'));
      expect(await dialog.findByText('fittings.ring.shipViewFailed')).toBeTruthy();
      expect(dialog.queryByRole('button', { name: 'fittings.ring.savePng' })).toBeNull();
    });

    it('draws no 3D until the ship is expanded when the setting is off', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      await useShipModel.getState().setValue('off');
      const { container } = render(<ShipHologram typeId={587} name="Rifter" padding={0.2} />);
      const expand = await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(screen.queryByRole('button', { name: 'fittings.ring.appearance' })).toBeNull();
      expect(posterOf(container)).toContain('/types/587/render');
      expect(show).not.toHaveBeenCalled();
      fireEvent.click(expand);
      await waitFor(() => expect(setExpanded).toHaveBeenCalledWith(true));
      expect(setPadding).toHaveBeenLastCalledWith(0);
      const [canvas, , options] = show.mock.calls[0] as ShowCall;
      expect(options.still).toBe(false);
      expect(canvas.isConnected).toBe(true);
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'common.close' })
      );
      await waitFor(() => expect(canvas.isConnected).toBe(false));
      expect(document.querySelector('canvas')).toBeNull();
    });
    it('shows the type on a canvas of its own and stops when it unmounts', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { container, unmount } = render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      const [canvas, typeId, options] = show.mock.calls[0] as ShowCall;
      expect(typeId).toBe(587);
      expect(container.contains(canvas)).toBe(true);
      unmount();
      expect(options.signal.aborted).toBe(true);
      expect(canvas.isConnected).toBe(false);
    });

    it('shows the fit’s mode at once, then moves to each mode the fit changes to', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { rerender } = render(<ShipHologram typeId={34828} name="Rifter" stance="defense" />);
      await waitFor(() => expect(setStance).toHaveBeenCalledWith('defense', false));
      expect((show.mock.calls[0] as ShowCall)[2].stance).toBe('defense');
      rerender(<ShipHologram typeId={34828} name="Rifter" stance="propulsion" />);
      expect(setStance).toHaveBeenLastCalledWith('propulsion', true);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('mounts the fit’s high slot modules by slot and follows each refit without reloading', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const fit = (typeIds: Record<number, number>) =>
        Object.entries(typeIds).map(([slotIndex, typeId]) => ({
          slot: 'high' as const,
          slotIndex: Number(slotIndex),
          typeId,
          state: 'online' as const,
        }));
      const midSlot = {
        slot: 'medium' as const,
        slotIndex: 0,
        typeId: 3841,
        state: 'online' as const,
      };
      const { rerender } = render(
        <ShipHologram typeId={587} name="Rifter" modules={[...fit({ 1: 486 }), midSlot]} />
      );
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].highSlots).toEqual([null, 486]);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(setHighSlots).not.toHaveBeenCalled();
      rerender(<ShipHologram typeId={587} name="Rifter" modules={fit({ 0: 486, 2: 486 })} />);
      expect(setHighSlots).toHaveBeenLastCalledWith([486, null, 486]);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('passes the fit’s subsystems to the view and follows each refit without reloading', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const fit = (ids: number[]) =>
        ids.map((typeId, slotIndex) => ({
          slot: 'subsystem' as const,
          slotIndex,
          typeId,
          state: 'online' as const,
        }));
      const { rerender } = render(
        <ShipHologram typeId={29984} name="Tengu" modules={fit([1, 2, 3, 4])} />
      );
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].subsystems).toEqual([1, 2, 3, 4]);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(setSubsystems).not.toHaveBeenCalled();
      rerender(<ShipHologram typeId={29984} name="Tengu" modules={fit([1, 2, 3, 5])} />);
      expect(setSubsystems).toHaveBeenLastCalledWith([1, 2, 3, 5]);
      rerender(<ShipHologram typeId={29984} name="Tengu" modules={fit([1, 2, 3])} />);
      rerender(<ShipHologram typeId={29984} name="Tengu" modules={fit([1, 2, 3, 6])} />);
      expect(setSubsystems.mock.calls).toEqual([[[1, 2, 3, 5]], [[1, 2, 3]], [[1, 2, 3, 6]]]);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('keeps the ship as it is when the body for a refit does not load', async () => {
      setSubsystems.mockImplementation(() => Promise.reject(new Error('body')));
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const fit = (typeId: number) => [
        { slot: 'subsystem' as const, slotIndex: 0, typeId, state: 'online' as const },
      ];
      const { rerender } = render(<ShipHologram typeId={29984} name="Tengu" modules={fit(1)} />);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      rerender(<ShipHologram typeId={29984} name="Tengu" modules={fit(2)} />);
      expect(setSubsystems).toHaveBeenCalledTimes(1);
      expect(show).toHaveBeenCalledTimes(1);
      expect(
        await screen.findByRole('button', { name: 'fittings.ring.expandShip' })
      ).toBeInTheDocument();
    });

    it('offers the warp pose only for a ship that has one, and moves it there and back', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      hasWarp.mockResolvedValue(true);
      render(<ShipHologram typeId={17480} name="Procurer" />);
      const toggle = await screen.findByRole('button', { name: 'fittings.ring.warpShip' });
      expect((show.mock.calls[0] as ShowCall)[2].warp).toBe(false);
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(toggle);
      expect(setWarp).toHaveBeenLastCalledWith(true, true);
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(toggle);
      expect(setWarp).toHaveBeenLastCalledWith(false, true);
    });

    it('comes back to rest when the fit changes ship', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      hasWarp.mockResolvedValue(true);
      const { rerender } = render(<ShipHologram typeId={17480} name="Procurer" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.warpShip' }));
      rerender(<ShipHologram typeId={17478} name="Retriever" />);
      rerender(<ShipHologram typeId={17480} name="Procurer" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(3));
      expect((show.mock.calls[2] as ShowCall)[2].warp).toBe(false);
      const toggle = await screen.findByRole('button', { name: 'fittings.ring.warpShip' });
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    });

    it('offers no warp control for a ship without a warp pose', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      render(<ShipHologram typeId={587} name="Rifter" />);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(setHighSlots).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'fittings.ring.warpShip' })).toBeNull();
    });

    it('offers Appearance, with Background only, for a ship without SKINs', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      render(<ShipHologram typeId={587} name="Rifter" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
      expect(screen.queryByRole('radiogroup', { name: 'fittings.ring.shipSkin' })).toBeNull();
    });

    it('has one Appearance button on the ring, with Background and SKIN, and no SKIN button', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      const appearance = await screen.findByRole('button', { name: 'fittings.ring.appearance' });
      expect(screen.queryByRole('button', { name: 'fittings.ring.shipSkin' })).toBeNull();
      fireEvent.click(appearance);
      expect(screen.getAllByRole('radiogroup')).toHaveLength(2);
    });

    it('has the same Appearance button, with Background, on a phone', async () => {
      const restore = stubViewport(PHONE_QUERY);
      try {
        vi.stubGlobal('WebGL2RenderingContext', class {});
        shows();
        skinsFor.mockResolvedValue(MEGATHRON_SKINS);
        render(<ShipHologram typeId={641} name="Megathron" />);
        const appearance = await screen.findByRole('button', {
          name: 'fittings.ring.appearance',
        });
        expect(screen.queryByRole('button', { name: 'fittings.ring.shipSkin' })).toBeNull();
        fireEvent.click(appearance);
        expect(screen.getAllByRole('radiogroup')).toHaveLength(2);
        fireEvent.click(screen.getByRole('radio', { name: 'fittings.ring.backgrounds.caldari' }));
        expect(setBackground).toHaveBeenLastCalledWith('caldari');
      } finally {
        restore();
      }
    });

    it('closes the panel when the window crosses the phone width, so none is left empty', async () => {
      let phone = true;
      const listeners = new Set<(event: MediaQueryListEvent) => void>();
      const spy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) =>
        Object.assign(fakeMediaQueryList(query, query === PHONE_QUERY && phone), {
          addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
            listeners.add(listener),
          removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
            listeners.delete(listener),
        })
      );
      try {
        vi.stubGlobal('WebGL2RenderingContext', class {});
        shows();
        render(<ShipHologram typeId={587} name="Rifter" />);
        fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
        expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
        phone = false;
        act(() =>
          listeners.forEach((listener) => listener({ matches: false } as MediaQueryListEvent))
        );
        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(screen.getByRole('button', { name: 'fittings.ring.appearance' })).toBeVisible();
      } finally {
        spy.mockRestore();
      }
    });

    it('lists Default then each SKIN, and wears a picked one at once without reloading', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      const choices = within(
        screen.getByRole('radiogroup', { name: 'fittings.ring.shipSkin' })
      ).getAllByRole('radio');
      expect(choices.map((choice) => choice.closest('label')?.textContent)).toEqual([
        'fittings.ring.defaultSkin',
        'Federal Police',
        'Quafe',
      ]);
      expect(choices[0]).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'Quafe' }));
      expect(setSkin).toHaveBeenLastCalledWith(102);
      expect(screen.getByRole('radio', { name: 'Quafe' })).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'fittings.ring.defaultSkin' }));
      expect(setSkin).toHaveBeenLastCalledWith(null);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('wears the SKIN last picked for each hull when it shows that hull again', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      const { rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Federal Police' }));
      expect((show.mock.calls[0] as ShowCall)[2].skin).toBeNull();
      rerender(<ShipHologram typeId={24690} name="Hyperion" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
      expect((show.mock.calls[1] as ShowCall)[2].skin).toBeNull();
      expect(screen.queryByRole('radiogroup')).toBeNull();
      rerender(<ShipHologram typeId={641} name="Megathron" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(3));
      expect((show.mock.calls[2] as ShowCall)[2].skin).toBe(101);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.getByRole('radio', { name: 'Federal Police' })).toBeChecked();
    });

    it('keeps the picked SKIN when the view is drawn again, even if this device cannot store it', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota');
      });
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      const { rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Quafe' }));
      rerender(<ShipHologram typeId={641} name="Megathron" compact />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
      expect((show.mock.calls[1] as ShowCall)[2].skin).toBe(102);
    });

    it('marks Default when the remembered SKIN is no longer offered', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      localStorage.setItem('shipSkin.641', '999');
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.getByRole('radio', { name: 'fittings.ring.defaultSkin' })).toBeChecked();
    });

    it('keeps the SKIN list usable, with a bare spinner on the picked SKIN until it is on', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      let worn: () => void = () => undefined;
      setSkin.mockReturnValue(new Promise<void>((resolve) => (worn = resolve)));
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.queryByRole('status')).toBeNull();
      fireEvent.click(screen.getByRole('radio', { name: 'Quafe' }));
      expect(screen.getByRole('status', { name: 'common.loadingEllipsis' })).toBeInTheDocument();
      expect(screen.queryByText('common.loadingEllipsis')).toBeNull();
      const skinRadios = () =>
        within(screen.getByRole('radiogroup', { name: 'fittings.ring.shipSkin' })).getAllByRole(
          'radio'
        );
      for (const radio of skinRadios()) expect(radio).toBeEnabled();
      worn();
      await waitFor(() =>
        expect(screen.queryByRole('status', { name: 'common.loadingEllipsis' })).toBeNull()
      );
    });

    it('starts on the ship’s race sky, without showing the nebula first, and on the nebula for a ship with none', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { rerender } = render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].background).toBe('minmatar');
      rerender(<ShipHologram typeId={17480} name="Procurer" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
      expect((show.mock.calls[1] as ShowCall)[2].background).toBe('default');
    });

    it('lists the backgrounds in the expanded view, and remembers a pick per ship', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: 'Megathron' })).getByRole('button', {
          name: 'fittings.ring.view.scene',
        })
      );
      const groups = screen.getAllByRole('radiogroup');
      expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual([
        'fittings.ring.background',
      ]);
      const labels = within(groups[0]!)
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent);
      expect(labels).toEqual([
        'fittings.ring.backgrounds.default',
        'fittings.ring.backgrounds.transparent',
        'fittings.ring.backgrounds.amarr',
        'fittings.ring.backgrounds.caldari',
        'fittings.ring.backgrounds.gallente',
        'fittings.ring.backgrounds.minmatar',
        'fittings.ring.backgrounds.jove',
      ]);
      expect(
        screen.getByRole('radio', { name: 'fittings.ring.backgrounds.gallente' })
      ).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'fittings.ring.backgrounds.transparent' }));
      expect(setBackground).toHaveBeenLastCalledWith('transparent');
      expect(localStorage.getItem('shipBackground.641')).toBe('transparent');
      fireEvent.click(screen.getByRole('radio', { name: 'fittings.ring.backgrounds.gallente' }));
      expect(localStorage.getItem('shipBackground.641')).toBe('gallente');
    });

    it('folds Background and SKIN on their own, and keeps them folded for any ship', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      const { rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      const background = screen.getByRole('button', { name: /fittings\.ring\.background/ });
      expect(background).toHaveAttribute('aria-expanded', 'true');
      expect(background).toHaveTextContent('fittings.ring.backgrounds.gallente');
      fireEvent.click(background);
      expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
      expect(screen.getByRole('radiogroup', { name: 'fittings.ring.shipSkin' })).toBeVisible();
      expect(localStorage.getItem('shipAppearance.folded.background')).toBe('1');
      expect(localStorage.getItem('shipAppearance.folded.skin')).toBeNull();
      rerender(<ShipHologram typeId={24690} name="Hyperion" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.getByRole('button', { name: /fittings\.ring\.background/ })).toHaveAttribute(
        'aria-expanded',
        'false'
      );
    });

    it('wears the remembered background at once when the ship is shown again', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      localStorage.setItem('shipBackground.641', 'jove');
      shows();
      render(<ShipHologram typeId={641} name="Megathron" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].background).toBe('jove');
    });

    it('says so when the canvas cannot be saved', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      capture.mockRejectedValue(new Error('blank'));
      render(<ShipHologram typeId={587} name="Rifter" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.savePng' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('fittings.ring.savePngFailed');
      expect(downloadBlob).not.toHaveBeenCalled();
    });

    it('saves the canvas as a PNG named for the ship, from the expanded view', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const blob = new Blob(['png']);
      capture.mockResolvedValue(blob);
      render(<ShipHologram typeId={587} name="Rifter/Navy" />);
      expect(screen.queryByRole('button', { name: 'fittings.ring.savePng' })).toBeNull();
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.savePng' }));
      await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith('Rifter Navy.png', blob));
    });

    it('keeps the render where it is when the ship cannot be shown', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      show.mockRejectedValue(new Error('no context'));
      const { container } = render(<ShipHologram typeId={641} name="Megathron" />);
      const poster = container.querySelector('img')!;
      await waitFor(() => expect(show).toHaveBeenCalled());
      await waitFor(() => expect(container.querySelector('canvas')).toBeNull());
      expect(container.querySelector('img')).toBe(poster);
      expect(poster.parentElement).toHaveClass('opacity-100');
    });

    it('brings the render back while the ship is drawn again', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { container, rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      const poster = container.querySelector('img')!;
      await waitFor(() => expect(poster.parentElement).toHaveClass('opacity-0'));
      show.mockReturnValue(new Promise(() => {}));
      rerender(<ShipHologram typeId={641} name="Megathron" compact />);
      expect(poster.parentElement).toHaveClass('opacity-100');
    });

    it('shows CCP’s render, at the size of the ring’s centre, until the ship is on the canvas', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      let finish: (view: unknown) => void = () => {};
      show.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      const { container } = render(<ShipHologram typeId={587} name="Rifter" padding={0.2} />);
      const poster = container.querySelector('img')!;
      expect(poster.getAttribute('src')).toContain('images.evetech.net/types/587/render');
      expect(poster).toHaveAttribute('loading', 'eager');
      expect(poster.parentElement).toHaveStyle({ inset: '10%' });
      expect(poster.parentElement).toHaveClass('opacity-100');
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2]).toMatchObject({
        glide: false,
        compact: false,
        animate: true,
      });
      await act(async () => finish({ setExpanded, setPadding }));
      expect(poster.parentElement).toHaveClass('opacity-0');
      expect(container.firstElementChild?.firstElementChild).toHaveClass('opacity-100');
    });

    it('asks a phone for the small render, which arrives sooner', () => {
      const restore = stubViewport(PHONE_QUERY);
      try {
        vi.stubGlobal('WebGL2RenderingContext', class {});
        show.mockReturnValue(new Promise(() => {}));
        const { container } = render(<ShipHologram typeId={587} name="Rifter" />);
        expect(posterOf(container)).toContain('types/587/render?size=256');
      } finally {
        restore();
      }
    });

    it('reveals the canvas without waiting for the ship’s warp pose or SKIN list', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      hasWarp.mockReturnValue(new Promise(() => {}));
      skinsFor.mockReturnValue(new Promise(() => {}));
      render(<ShipHologram typeId={587} name="Rifter" />);
      expect(
        await screen.findByRole('button', { name: 'fittings.ring.expandShip' })
      ).toBeInTheDocument();
    });

    it('asks for the ship list and SKINs while the ship tree is still loading', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      loadShipTree.mockReturnValue(new Promise(() => {}));
      render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(skinsFor).toHaveBeenCalledWith(587));
      expect(hasWarp).toHaveBeenCalledWith(587);
      expect(show).not.toHaveBeenCalled();
    });

    it('keeps the hull inside the ring by padding the picture, and drops the padding when expanded', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      render(<ShipHologram typeId={587} name="Rifter" padding={0.2} />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      expect((show.mock.calls[0] as ShowCall)[2]).toMatchObject({ padding: 0.2 });
      expect(setPadding).toHaveBeenLastCalledWith(0);
      fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
      await waitFor(() => expect(setPadding).toHaveBeenLastCalledWith(0.2));
    });

    it('puts the buttons where the caller says, so a ring can lift them clear of its slot band', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      render(<ShipHologram typeId={587} name="Rifter" controlsBottom="13%" />);
      const expand = await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(expand.closest('[style*="bottom"]')).toHaveStyle({ bottom: '13%' });
    });

    it('moves the one canvas into a full-page view and back, telling the ship each time', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { container } = render(<ShipHologram typeId={587} name="Rifter" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      const dialog = screen.getByRole('dialog', { name: 'Rifter' });
      const [canvas] = show.mock.calls[0] as ShowCall;
      expect(dialog.contains(canvas)).toBe(true);
      expect(setExpanded).toHaveBeenLastCalledWith(true);
      fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
      await waitFor(() => expect(container.firstElementChild?.contains(canvas)).toBe(true));
      expect(setExpanded).toHaveBeenLastCalledWith(false);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('fills in at once under reduced motion', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      shows();
      const { rerender } = render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].animate).toBe(false);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      const playing = { slots: [0], modules: [10] };
      rerender(<ShipHologram typeId={587} name="Rifter" playing={playing} />);
      expect(setActive).toHaveBeenLastCalledWith(playing, false);
    });

    it('stays gone when it is torn down before the ship rejects', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      let reject: (error: Error) => void = () => {};
      show.mockReturnValue(new Promise<void>((_, r) => (reject = r)));
      const { unmount } = render(<ShipHologram typeId={1} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalled());
      unmount();
      reject(new Error('aborted'));
      await Promise.resolve();
    });

    it("falls back to CCP's render when the ship cannot be shown", async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      show.mockRejectedValue(new Error('no hologram'));
      const { container } = render(<ShipHologram typeId={1} name="Rifter" />);
      await waitFor(() =>
        expect(posterOf(container)).toContain('images.evetech.net/types/1/render')
      );
    });

    it('shows the siege pose while the fit is in siege and leaves it after', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { rerender } = render(<ShipHologram typeId={19720} name="Revelation" siege />);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect((show.mock.calls[0] as ShowCall)[2].siege).toBe(true);
      rerender(<ShipHologram typeId={19720} name="Revelation" />);
      expect(setSiege).toHaveBeenLastCalledWith(false, true);
      rerender(<ShipHologram typeId={19720} name="Revelation" siege />);
      expect(setSiege).toHaveBeenLastCalledWith(true, true);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('keeps the warp button truthful around siege', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      hasWarp.mockResolvedValue(true);
      const { rerender } = render(<ShipHologram typeId={19720} name="Revelation" />);
      const toggle = await screen.findByRole('button', { name: 'fittings.ring.warpShip' });
      fireEvent.click(toggle);
      expect(setWarp).toHaveBeenLastCalledWith(true, true);

      rerender(<ShipHologram typeId={19720} name="Revelation" siege />);
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      expect(setSiege).toHaveBeenLastCalledWith(true, true);

      fireEvent.click(toggle);
      expect(setWarp).toHaveBeenLastCalledWith(true, true);
      expect(toggle).toHaveAttribute('aria-pressed', 'true');

      setWarp.mockClear();
      fireEvent.click(toggle);
      expect(setWarp).toHaveBeenLastCalledWith(false, true);
      expect(setSiege).toHaveBeenLastCalledWith(true, true);
    });

    const openAppearance = async () =>
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
    const logo = (kind: 'Corporation' | 'Alliance') =>
      screen.findByRole('button', { name: `fittings.ring.show${kind}Logo` });
    const withPilot = (allianceId: number | null) => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      useActiveCharacter.setState({ activeCharacterId: 9 });
      loadPilotProfile.mockResolvedValue({ corporationId: 11, allianceId });
    };

    it('switches each logo on its own, and remembers both for the hull', async () => {
      withPilot(22);
      const { unmount } = render(<ShipHologram typeId={587} name="Rifter" />);
      await openAppearance();
      expect(await logo('Corporation')).toHaveAttribute('aria-pressed', 'false');
      expect((show.mock.calls[0] as ShowCall)[2].emblems).toBeNull();
      fireEvent.click(await logo('Alliance'));
      expect(await logo('Alliance')).toHaveAttribute('aria-pressed', 'true');
      expect(await logo('Corporation')).toHaveAttribute('aria-pressed', 'false');
      expect(setEmblems).toHaveBeenLastCalledWith({ allianceId: 22, corporationId: null });
      fireEvent.click(await logo('Corporation'));
      expect(setEmblems).toHaveBeenLastCalledWith({ allianceId: 22, corporationId: 11 });
      fireEvent.click(await logo('Alliance'));
      unmount();
      setEmblems.mockClear();

      render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() =>
        expect([
          (show.mock.calls[1] as ShowCall | undefined)?.[2].emblems,
          setEmblems.mock.lastCall?.[0],
        ]).toContainEqual({ allianceId: null, corporationId: 11 })
      );
      await openAppearance();
      fireEvent.click(await logo('Corporation'));
      expect(setEmblems).toHaveBeenLastCalledWith(null);
    });

    it('reads a choice saved before the split as both logos on', async () => {
      localStorage.setItem('shipLogos.587', '1');
      withPilot(22);
      render(<ShipHologram typeId={587} name="Rifter" />);
      await openAppearance();
      expect(await logo('Alliance')).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(await logo('Corporation'));
      expect(setEmblems).toHaveBeenLastCalledWith({ allianceId: 22, corporationId: null });
    });

    it('offers the corporation alone without an alliance, and a glyph for a logo that fails', async () => {
      withPilot(null);
      render(<ShipHologram typeId={587} name="Rifter" />);
      await openAppearance();
      const toggle = await logo('Corporation');
      expect(screen.queryByRole('button', { name: 'fittings.ring.showAllianceLogo' })).toBeNull();
      const image = toggle.querySelector('img')!;
      expect(image.src).toContain('/corporations/11/logo');
      fireEvent.error(image);
      expect(toggle.querySelector('img')).toBeNull();
      expect(toggle.querySelector('svg')).not.toBeNull();
    });

    it('offers only the logo the ship has a banner for', async () => {
      withPilot(22);
      logosFor.mockResolvedValue({ corporation: false, alliance: true });
      render(<ShipHologram typeId={587} name="Rifter" />);
      await openAppearance();
      expect(await logo('Alliance')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'fittings.ring.showCorporationLogo' })
      ).toBeNull();
    });

    it('has no SKIN panel for logos on a ship without banners, and never looks the pilot up', async () => {
      withPilot(22);
      logosFor.mockResolvedValue({ corporation: false, alliance: false });
      render(<ShipHologram typeId={670} name="Capsule" />);
      await openAppearance();
      await screen.findByText('fittings.ring.background');
      await waitFor(() => expect(logosFor).toHaveBeenCalledWith(670));
      expect(screen.queryByRole('button', { name: /Logo$/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /shipSkin/ })).toBeNull();
      expect(loadPilotProfile).not.toHaveBeenCalled();
    });

    it('offers no logo switch without a character', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      render(<ShipHologram typeId={587} name="Rifter" />);
      await openAppearance();
      await screen.findByText('fittings.ring.background');
      expect(screen.queryByRole('button', { name: /Logo$/ })).toBeNull();
      expect(loadPilotProfile).not.toHaveBeenCalled();
    });
  });

  describe('full view controls', () => {
    const openFull = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      return within(await screen.findByRole('dialog'));
    };
    const ready = () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      hasWarp.mockResolvedValue(true);
    };
    const names = (view: ReturnType<typeof within>) =>
      within(view.getByRole('group', { name: 'fittings.ring.view.controls' }))
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label'));

    it('offers only warp and background for a plain hull', async () => {
      ready();
      render(<ShipHologram typeId={587} name="Rifter" />);
      expect(names(await openFull())).toEqual([
        'fittings.ring.warpShip',
        'fittings.ring.view.scene',
      ]);
    });

    it('makes room beside the ship for an open list, and gives it back', async () => {
      ready();
      render(<ShipHologram typeId={587} name="Rifter" />);
      const view = await openFull();
      const controls = view.getByRole('group', { name: 'fittings.ring.view.controls' });
      const toggle = within(controls).getByRole('button', { name: 'fittings.ring.view.scene' });
      expect(controls.parentElement!.style.paddingRight).toBe('');
      fireEvent.click(toggle);
      expect(controls.parentElement!.style.paddingRight).toBe('25rem');
      fireEvent.click(toggle);
      expect(controls.parentElement!.style.paddingRight).toBe('');
    });

    it('adds siege only when the hull has a siege look and the fit a siege module', async () => {
      ready();
      hasSiege.mockResolvedValue(true);
      const { rerender } = render(<ShipHologram typeId={28710} name="Golem" hullGroup={900} />);
      const view = await openFull();
      expect(view.queryByRole('button', { name: /siegeName/ })).toBeNull();
      rerender(<ShipHologram typeId={28710} name="Golem" hullGroup={900} siegeFitted />);
      expect(
        view.getByRole('button', { name: 'fittings.ring.view.siegeName.bastion' })
      ).toHaveAttribute('aria-pressed', 'false');
    });

    it('previews siege, and rests again on close', async () => {
      ready();
      hasSiege.mockResolvedValue(true);
      render(<ShipHologram typeId={19720} name="Revelation" hullGroup={485} siegeFitted />);
      const view = await openFull();
      const siege = view.getByRole('button', { name: 'fittings.ring.view.siegeName.siege' });
      fireEvent.click(siege);
      expect(siege).toHaveAttribute('aria-pressed', 'true');
      expect(setSiege).toHaveBeenLastCalledWith(true, true);
      fireEvent.click(view.getByRole('button', { name: 'common.close' }));
      await waitFor(() => expect(setSiege).toHaveBeenLastCalledWith(false, true));
    });

    it('opens out of siege whatever the fit runs, and the ring is back in it on close', async () => {
      ready();
      hasSiege.mockResolvedValue(true);
      render(<ShipHologram typeId={19720} name="Revelation" siege siegeFitted />);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      setSiege.mockClear();
      const view = await openFull();
      expect(
        view.getByRole('button', { name: 'fittings.ring.view.siegeName.siege' })
      ).toHaveAttribute('aria-pressed', 'false');
      expect(setSiege.mock.calls).toEqual([[false, true]]);
      fireEvent.click(view.getByRole('button', { name: 'common.close' }));
      await waitFor(() => expect(setSiege).toHaveBeenLastCalledWith(true, true));
    });

    it('keeps warp and siege exclusive', async () => {
      ready();
      hasSiege.mockResolvedValue(true);
      render(<ShipHologram typeId={19720} name="Revelation" siege siegeFitted />);
      const view = await openFull();
      const siege = view.getByRole('button', { name: 'fittings.ring.view.siegeName.siege' });
      const warp = view.getByRole('button', { name: 'fittings.ring.warpShip' });
      fireEvent.click(warp);
      expect(siege).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(siege);
      expect(warp).toHaveAttribute('aria-pressed', 'false');
      expect(siege).toHaveAttribute('aria-pressed', 'true');
      expect(setSiege).toHaveBeenLastCalledWith(true, true);
    });

    it('previews a tactical destroyer’s stances, starting from the fit’s', async () => {
      ready();
      render(<ShipHologram typeId={34828} name="Jackdaw" stance="defense" />);
      const view = await openFull();
      const stance = (kind: string) =>
        view.getByRole('button', { name: `fittings.mode.kind.${kind}` });
      expect(stance('defense')).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(stance('sharpshooter'));
      expect(setStance).toHaveBeenLastCalledWith('sharpshooter', true);
      expect(stance('sharpshooter')).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(view.getByRole('button', { name: 'common.close' }));
      await waitFor(() => expect(setStance).toHaveBeenLastCalledWith('defense', true));
    });

    it('picks a stance from one button on a phone', async () => {
      const restore = stubViewport(PHONE_QUERY);
      try {
        ready();
        render(<ShipHologram typeId={34828} name="Jackdaw" stance="defense" />);
        const view = await openFull();
        expect(names(view)).toHaveLength(3);
        fireEvent.click(view.getByRole('button', { name: /view\.stance:/ }));
        fireEvent.click(
          await screen.findByRole('button', { name: 'fittings.mode.kind.propulsion' })
        );
        expect(setStance).toHaveBeenLastCalledWith('propulsion', true);
        expect(screen.queryByRole('button', { name: 'fittings.mode.kind.propulsion' })).toBeNull();
      } finally {
        restore();
      }
    });

    it('opens the SKIN grid from its own button and searches a long list', async () => {
      ready();
      skinsFor.mockResolvedValue(
        Array.from({ length: 12 }, (_, i) => ({
          skinId: i + 1,
          name: i === 0 ? 'Quafe' : `Paint ${i}`,
          materialSetId: 101 + i,
        }))
      );
      render(<ShipHologram typeId={641} name="Megathron" />);
      const view = await openFull();
      fireEvent.click(view.getByRole('button', { name: 'fittings.ring.shipSkin' }));
      const search = screen.getByRole('searchbox', { name: 'fittings.ring.view.searchSkins' });
      fireEvent.change(search, { target: { value: 'qua' } });
      expect(screen.getAllByRole('radio')).toHaveLength(1);
      fireEvent.change(search, { target: { value: 'nothing' } });
      expect(screen.getByText('fittings.ring.view.noSkinMatch')).toBeInTheDocument();
    });

    const group = (kind: ModuleGroup['kind'], modules: number[], slots: number[] = []) => ({
      kind,
      slots,
      modules,
    });
    const effectButton = (kind: string) =>
      screen.getByRole('button', { name: `fittings.ring.view.effect.${kind}` });

    it('opens with every module off, one still playing on the ring too, and off again next time', async () => {
      ready();
      modulesFor.mockResolvedValue([group('guns', [10], [0, 1]), group('propulsion', [20])]);
      const playing = { slots: [0], modules: [10] };
      render(<ShipHologram typeId={641} name="Megathron" playing={playing} />);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(setActive.mock.calls).toEqual([[playing, true]]);
      setActive.mockClear();
      const view = await openFull();
      expect(await screen.findByRole('button', { name: /effect.guns/ })).toHaveAttribute(
        'aria-pressed',
        'false'
      );
      expect(effectButton('propulsion')).toHaveAttribute('aria-pressed', 'false');
      expect(setActive.mock.calls).toEqual([[{ slots: [], modules: [] }, true]]);
      fireEvent.click(effectButton('propulsion'));
      expect(setActive).toHaveBeenLastCalledWith({ slots: [], modules: [20] }, true);
      fireEvent.click(effectButton('guns'));
      expect(setActive).toHaveBeenLastCalledWith({ slots: [0, 1], modules: [10, 20] }, true);
      fireEvent.click(effectButton('propulsion'));
      expect(setActive).toHaveBeenLastCalledWith({ slots: [0, 1], modules: [10] }, true);
      fireEvent.click(view.getByRole('button', { name: 'common.close' }));
      await waitFor(() => expect(setActive).toHaveBeenLastCalledWith(playing, true));
      await openFull();
      expect(await screen.findByRole('button', { name: /effect.guns/ })).toHaveAttribute(
        'aria-pressed',
        'false'
      );
    });

    it('passes a missile speed on, and a changed one, without drawing the ship again', async () => {
      ready();
      modulesFor.mockResolvedValue([group('missiles', [10], [0, 1])]);
      const running = { slots: [0], modules: [10] };
      const ship = (speeds?: Record<number, number>) => (
        <ShipHologram typeId={24698} name="Drake" playing={running} speeds={speeds} />
      );
      const { rerender } = render(ship());
      const view = await openFull();
      fireEvent.click(await screen.findByRole('button', { name: /effect.missiles/ }));
      const all = { slots: [0, 1], modules: [10] };
      expect(setActive).toHaveBeenLastCalledWith(all, true);
      rerender(ship({ 0: 8600, 1: 8600 }));
      expect(setActive).toHaveBeenLastCalledWith({ ...all, speeds: { 0: 8600, 1: 8600 } }, true);
      fireEvent.click(view.getByRole('button', { name: 'common.close' }));
      rerender(ship({ 0: 9000, 1: 9000 }));
      await waitFor(() =>
        expect(setActive).toHaveBeenLastCalledWith({ ...running, speeds: { 0: 9000 } }, true)
      );
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('hands the viewer every fitted type, and names a kind it does not know yet', async () => {
      ready();
      modulesFor.mockResolvedValue([group('futureBeam' as ModuleGroup['kind'], [40])]);
      const at = { state: 'active' } as const;
      const modules = [
        { ...at, slot: 'high', slotIndex: 0, typeId: 10 },
        { ...at, slot: 'high', slotIndex: 1, typeId: 40 },
        { ...at, slot: 'med', slotIndex: 0, typeId: 50 },
      ] as Parameters<typeof ShipHologram>[0]['modules'];
      render(<ShipHologram typeId={641} name="Megathron" modules={modules} />);
      await openFull();
      await waitFor(() => expect(effectButton('other')).toBeInTheDocument());
      expect(modulesFor).toHaveBeenLastCalledWith(641, {
        highSlots: [10, 40],
        modules: [10, 40, 50],
        subsystems: [],
      });
    });

    it('plays modules only once the ship is on screen, as they stand by then', async () => {
      let appear = () => {};
      shows();
      const view = await show();
      show.mockReset();
      show.mockReturnValue(new Promise((resolve) => (appear = () => resolve(view))));
      vi.stubGlobal('WebGL2RenderingContext', class {});
      const { rerender } = render(
        <ShipHologram typeId={641} name="Megathron" playing={{ slots: [0], modules: [10] }} />
      );
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2]).not.toHaveProperty('active');
      const now = { slots: [], modules: [20] };
      rerender(<ShipHologram typeId={641} name="Megathron" playing={now} />);
      expect(setActive).not.toHaveBeenCalled();
      await act(async () => appear());
      expect(setActive.mock.calls).toEqual([[now, true]]);
    });

    it('drops a preview when another ship takes its place', async () => {
      ready();
      modulesFor.mockResolvedValue([group('propulsion', [20])]);
      const { rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      await openFull();
      fireEvent.click(await screen.findByRole('button', { name: /effect.propulsion/ }));
      expect(effectButton('propulsion')).toHaveAttribute('aria-pressed', 'true');
      rerender(<ShipHologram typeId={587} name="Rifter" />);
      expect(await screen.findByRole('button', { name: /effect.propulsion/ })).toHaveAttribute(
        'aria-pressed',
        'false'
      );
    });

    it('folds two kinds into a closed menu in the phone’s bottom bar', async () => {
      stubViewport(PHONE_QUERY);
      ready();
      modulesFor.mockResolvedValue([group('guns', [10], [0]), group('propulsion', [20])]);
      render(<ShipHologram typeId={587} name="Rifter" />);
      await openFull();
      expect(
        await screen.findByRole('button', { name: 'fittings.ring.view.modulesOnName' })
      ).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('button', { name: /view.effect/ })).toBeNull();
    });

    it('gathers more than two kinds under one button, with one press to stop them all', async () => {
      ready();
      modulesFor.mockResolvedValue([
        group('missiles', [10], [0]),
        group('propulsion', [20]),
        group('shieldBooster', [30]),
      ]);
      render(<ShipHologram typeId={24698} name="Drake" />);
      await openFull();
      const menu = await screen.findByRole('button', { name: 'fittings.ring.view.modulesOnName' });
      expect(screen.queryByRole('button', { name: /view.effect/ })).toBeNull();
      fireEvent.click(menu);
      const allOff = screen.getByRole('button', { name: 'fittings.ring.view.allOff' });
      expect(allOff).toBeDisabled();
      expect(effectButton('missiles')).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(effectButton('shieldBooster'));
      expect(effectButton('shieldBooster')).toHaveAttribute('aria-pressed', 'true');
      expect(setActive).toHaveBeenLastCalledWith({ slots: [], modules: [30] }, true);
      fireEvent.click(allOff);
      expect(setActive).toHaveBeenLastCalledWith({ slots: [], modules: [] }, true);
      expect(allOff).toBeDisabled();
    });

    it('plays on the ring what was just switched on, with no buttons there', async () => {
      ready();
      modulesFor.mockResolvedValue([group('guns', [10], [0])]);
      const { rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(setActive.mock.calls).toEqual([[{ slots: [], modules: [] }, true]]);
      const playing = { slots: [], modules: [20] };
      rerender(<ShipHologram typeId={641} name="Megathron" playing={playing} />);
      expect(setActive).toHaveBeenLastCalledWith(playing, true);
      expect(modulesFor).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /view.effect/ })).toBeNull();
    });

    it('moves the sun and dirt from the Scene panel, remembers them for the hull, and resets both', async () => {
      ready();
      hasDirt.mockResolvedValue(true);
      const { unmount } = render(<ShipHologram typeId={587} name="Rifter" />);
      const view = await openFull();
      fireEvent.click(view.getByRole('button', { name: 'fittings.ring.view.scene' }));
      const reset = screen.getByRole('button', { name: 'fittings.ring.light.reset' });
      expect(reset).toBeDisabled();
      const direction = screen.getByRole('slider', { name: 'fittings.ring.light.direction' });
      expect(direction).toHaveValue('-40');
      fireEvent.change(direction, { target: { value: '-90' } });
      expect(setSun).toHaveBeenLastCalledWith({ direction: 270, height: 33 });
      fireEvent.change(screen.getByRole('slider', { name: 'fittings.ring.light.dirt' }), {
        target: { value: '0.5' },
      });
      expect(setDirt).toHaveBeenLastCalledWith(0.5);
      unmount();
      render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
      expect((show.mock.calls[1] as ShowCall)[2]).toMatchObject({
        sun: { direction: 270, height: 33 },
        dirt: 0.5,
      });
      fireEvent.click((await openFull()).getByRole('button', { name: 'fittings.ring.view.scene' }));
      fireEvent.click(screen.getByRole('button', { name: 'fittings.ring.light.reset' }));
      expect(setSun).toHaveBeenLastCalledWith(null);
      expect(setDirt).toHaveBeenLastCalledWith(null);
    });

    it('offers no dirt for a hull without it', async () => {
      ready();
      render(<ShipHologram typeId={587} name="Rifter" />);
      fireEvent.click((await openFull()).getByRole('button', { name: 'fittings.ring.view.scene' }));
      expect(screen.getAllByRole('slider')).toHaveLength(2);
    });
  });
});
