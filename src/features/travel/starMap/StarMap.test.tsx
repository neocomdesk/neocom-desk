import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { NARROW_QUERY } from '@/lib/useIsNarrow';
import { stubViewport } from '@/test/viewport';
import { ContextMenuContent, ContextMenuItem } from '@/components/ui/ContextMenu';
import type { MapExit, StarMapModel } from '@/engine/starMap/model';
import securityLayer from './layers/securityLayer';
import { StarMap } from './StarMap';
import { useMapOverlay, useStarMap, type MapViewMode } from './starMapContext';
import { renderFrame, type FrameState } from './starMapRender';

const overlays = vi.hoisted(() => ({ list: [] as (() => null)[] }));
const drawn = vi.hoisted(() => ({
  frame: { plan: 'pan' as const, regionLabels: [], exitLabels: [], systemNames: false },
}));

vi.mock('./mapBake', () => ({ prepareLayer: () => ({}) }));
vi.mock('./starMapRender', () => ({ renderFrame: vi.fn(() => drawn.frame) }));
vi.mock('@/lib/useMediaQuery', async (original) => ({
  ...(await original<typeof import('@/lib/useMediaQuery')>()),
  usePrefersReducedMotion: () => true,
}));
vi.mock('@/sde/loadMarketSde', () => ({
  loadSystemPositions: () => Promise.resolve([1, -10, 0, 0, 2, 10, 0, 10, 3, 10, 5, -10]),
}));
vi.mock('./overlays/registry', () => ({
  get MAP_OVERLAYS() {
    return overlays.list;
  },
}));

const sys = (id: number, x: number, y: number) => ({
  id,
  name: `S${id}`,
  x,
  y,
  security: 0.5,
  regionId: 1,
  constellationId: 1,
});
const systems = [sys(1, 50, 50), sys(2, 900, 900), sys(3, 1000, 100)];
const model = {
  size: 1000,
  systems,
  byId: new Map(systems.map((s) => [s.id, s])),
  indexOf: new Map(systems.map((s, i) => [s.id, i])),
  edges: [],
  regions: [],
} as unknown as StarMapModel;

const TRIP_FRAME = { id: 'trip', order: 0, fitIds: [2, 3] };

function TripFit() {
  const [planned, setPlanned] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setPlanned(true), 50);
    return () => clearTimeout(id);
  }, []);
  useMapOverlay(planned ? TRIP_FRAME : null);
  return null;
}

function Sheet() {
  const { setBottomCover } = useStarMap();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    setBottomCover({ el: ref.current!, settled: true });
    return () => setBottomCover(null);
  }, [setBottomCover]);
  return <div ref={ref} data-sheet="" />;
}

const sheetTop = { value: 200 };

const lastCamera = () => (vi.mocked(renderFrame).mock.lastCall![1] as FrameState).camera;

const mapOf = (
  selectedId: number | null,
  homeId: number | null = null,
  view?: { mode: MapViewMode; onChange: (mode: MapViewMode) => void }
) => (
  <StrictMode>
    <StarMap
      model={model}
      view={view?.mode}
      onViewChange={view?.onChange}
      layer={securityLayer}
      data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
      selectedId={selectedId}
      homeId={homeId}
      onSelect={() => {}}
    />
  </StrictMode>
);

const renderMap = (selectedId: number | null) => render(mapOf(selectedId));

describe('StarMap', () => {
  beforeEach(() => {
    overlays.list = [];
    vi.mocked(renderFrame).mockClear();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('draws under StrictMode, whose effect replay cancels the first frame', async () => {
    const { container } = renderMap(null);
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    expect(container.querySelector('[role="application"]')).toHaveAttribute('data-zoom');
  });

  it('keeps the selected system centred when the trip fit arrives after it', async () => {
    overlays.list = [TripFit];
    renderMap(1);
    await waitFor(() =>
      expect((vi.mocked(renderFrame).mock.lastCall![1] as FrameState).overlays).toHaveLength(1)
    );
    const cam = lastCamera();
    expect(50 * cam.z + cam.x).toBeCloseTo(200);
    expect(50 * cam.z + cam.y).toBeCloseTo(150);
  });

  it('stays put when the selection closes or the Current System changes while one is selected', async () => {
    const { rerender } = render(mapOf(1));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    const before = lastCamera();
    vi.mocked(renderFrame).mockClear();
    rerender(mapOf(1, 2));
    rerender(mapOf(null, 2));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    expect(lastCamera()).toEqual(before);
  });

  it('centres on the Current System when it loads after the first draw', async () => {
    const { rerender } = render(mapOf(null));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    rerender(mapOf(null, 2));
    await waitFor(() => {
      const cam = lastCamera();
      expect(900 * cam.z + cam.x).toBeCloseTo(200);
      expect(900 * cam.z + cam.y).toBeCloseTo(150);
    });
  });

  it('draws the true positions with a depth cue in 3D, and the flat model again in 2D', async () => {
    const onChange = vi.fn();
    const lastFrame = () => vi.mocked(renderFrame).mock.lastCall![1] as FrameState;
    const { rerender } = render(mapOf(null, null, { mode: '3d', onChange }));
    await waitFor(() => expect(lastFrame().model).not.toBe(model));
    expect(lastFrame().depth).not.toBeNull();
    expect(model.byId.get(1)).toMatchObject({ x: 50, y: 50 });

    fireEvent.click(screen.getByRole('button', { name: '2D' }));
    expect(onChange).toHaveBeenCalledWith('2d');

    rerender(mapOf(null, null, { mode: '2d', onChange }));
    await waitFor(() => expect(lastFrame().model).toBe(model));
    expect(lastFrame().depth).toBeNull();
  });

  it('reports a pan, zoom or Fit by the reader, not its own flights', async () => {
    const onUserMove = vi.fn();
    render(
      <StarMap
        model={model}
        layer={securityLayer}
        data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
        selectedId={1}
        onSelect={() => {}}
        onUserMove={onUserMove}
      />
    );
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    expect(onUserMove).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowLeft' });
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fit' }));
    expect(onUserMove).toHaveBeenCalledTimes(3);
  });

  it("My location selects the active Character's Current System", async () => {
    const onSelect = vi.fn();
    const onUserMove = vi.fn();
    const props = {
      model,
      layer: securityLayer,
      data: { values: new Map(), fetchedAt: null, status: 'ready' as const },
      onSelect,
      onUserMove,
      homeId: 2,
    };
    const { rerender } = render(<StarMap {...props} selectedId={null} />);
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Go to my location' }));
    expect(onSelect).toHaveBeenCalledWith(2);
    expect(onUserMove).toHaveBeenCalledTimes(1);

    rerender(<StarMap {...props} selectedId={2} />);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowLeft' });
    const centreX = () => systems[1].x * lastCamera().z + lastCamera().x;
    await waitFor(() => expect(Math.abs(centreX() - 200)).toBeGreaterThan(1));
    onSelect.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Go to my location' }));
    expect(onSelect).not.toHaveBeenCalled();
    await waitFor(() => expect(centreX()).toBeCloseTo(200, 0));
  });

  it('My location is disabled with a reason while no Current System is known', async () => {
    const onSelect = vi.fn();
    render(
      <StarMap
        model={model}
        layer={securityLayer}
        data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
        selectedId={null}
        onSelect={onSelect}
      />
    );
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    const button = screen.getByRole('button', { name: 'Go to my location' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(button);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.focus(button);
    expect(
      await screen.findAllByText(
        "The active Character's Current System is unknown or not on the map"
      )
    ).not.toHaveLength(0);
  });

  it('folds the legend behind a button in the row of map controls on a narrow screen', async () => {
    stubViewport(NARROW_QUERY);
    render(
      <StarMap
        model={model}
        layer={securityLayer}
        data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
        selectedId={null}
        onSelect={() => {}}
        legend={<p>Key</p>}
      />
    );
    expect(screen.queryByText('Key')).toBeNull();
    const button = screen.getByRole('button', { name: 'Legend' });
    expect(button.parentElement).toContainElement(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(button);
    expect(await screen.findByRole('dialog', { name: 'Legend' })).toHaveTextContent('Key');
  });

  it('fits a trip above the row of controls on a narrow screen', async () => {
    stubViewport(NARROW_QUERY);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(50);
    overlays.list = [TripFit];
    renderMap(null);
    await waitFor(() => {
      const cam = lastCamera();
      expect(900 * cam.z + cam.y).toBeLessThanOrEqual(300 - 50 - 24 + 1);
    });
    expect((vi.mocked(renderFrame).mock.lastCall![1] as FrameState).overlays).toHaveLength(1);
  });

  it('shows the legend under the map, with no button, on a wide screen', async () => {
    render(
      <StarMap
        model={model}
        layer={securityLayer}
        data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
        selectedId={null}
        onSelect={() => {}}
        legend={<p>Key</p>}
      />
    );
    expect(screen.getByRole('application')).not.toContainElement(screen.getByText('Key'));
    expect(screen.queryByRole('button', { name: 'Legend' })).toBeNull();
  });

  it('reserves no room for a row of controls a tall sheet hides', async () => {
    stubViewport(NARROW_QUERY);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(50);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      return (
        this.hasAttribute('data-sheet') ? { top: 10 } : { top: 0, bottom: 300, height: 300 }
      ) as DOMRect;
    });
    render(
      <StarMap
        model={model}
        layer={securityLayer}
        data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
        selectedId={1}
        onSelect={() => {}}
        cover="bottom"
      >
        <Sheet />
      </StarMap>
    );
    await waitFor(() => {
      const cam = lastCamera();
      expect(50 * cam.z + cam.y).toBeCloseTo(5);
    });
  });

  it('offers no 2D / 3D toggle without a handler', async () => {
    renderMap(null);
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    expect(screen.queryByRole('group', { name: 'Map view' })).toBeNull();
  });
});

describe('StarMap region exits', () => {
  const exit = { id: 99, name: 'Out', x: 500, y: 500, from: systems[0] } as MapExit;
  const lastFrame = () => vi.mocked(renderFrame).mock.lastCall![1] as FrameState;
  const at = (point: { x: number; y: number }) => {
    const c = lastCamera();
    return { clientX: point.x * c.z + c.x, clientY: point.y * c.z + c.y };
  };
  const tap = (canvas: HTMLElement, point: { clientX: number; clientY: number }) => {
    const pointer = { pointerType: 'mouse', isPrimary: true, pointerId: 1, buttons: 1, ...point };
    fireEvent.pointerDown(canvas, pointer);
    fireEvent.pointerUp(canvas, { ...pointer, buttons: 0 });
  };

  beforeEach(() => {
    vi.mocked(renderFrame).mockClear();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  const exitMap = (onSelect: (id: number | null) => void) => (
    <StarMap
      model={{ ...model, regionView: true, exits: [exit], extent: [...systems, exit] }}
      layer={securityLayer}
      data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
      selectedId={null}
      onSelect={onSelect}
    />
  );

  it('selects the outside system on a tap, and names the exit under the pointer', async () => {
    const onSelect = vi.fn();
    const { container } = render(exitMap(onSelect));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    const canvas = container.querySelector('canvas')!;
    fireEvent.pointerMove(canvas, { pointerType: 'mouse', ...at(exit) });
    await waitFor(() => expect(lastFrame().hoverExit).toBe(exit));
    expect(lastFrame().hoverId).toBeNull();
    tap(canvas, at(exit));
    expect(onSelect).toHaveBeenCalledWith(99);
  });
});

describe('StarMap region name', () => {
  const regionNames: Record<number, string> = { 1: 'Placid', 2: 'Essence' };
  const named = {
    ...model,
    systems: systems.map((s) => (s.id === 2 ? { ...s, regionId: 2 } : s)),
    regionName: (id: number) => regionNames[id],
  } as unknown as StarMapModel;
  const props = {
    layer: securityLayer,
    data: { values: new Map(), fetchedAt: null, status: 'ready' as const },
    selectedId: null,
    onSelect: () => {},
  };

  beforeEach(() => {
    vi.useFakeTimers();
    drawn.frame.systemNames = true;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    drawn.frame.systemNames = false;
  });
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('follows a pan only once the map settles', () => {
    render(<StarMap {...props} model={named} homeId={1} />);
    wait(400);
    expect(screen.getByText('Placid')).toBeInTheDocument();
    const map = screen.getByRole('application');
    for (let i = 0; i < 30; i++) {
      fireEvent.keyDown(map, { key: 'ArrowRight' });
      fireEvent.keyDown(map, { key: 'ArrowDown' });
      wait(20);
      expect(screen.getByText('Placid')).toBeInTheDocument();
    }
    wait(400);
    expect(screen.queryByText('Placid')).toBeNull();
    expect(screen.getByText('Essence')).toBeInTheDocument();
  });

  it('is absent while system names are hidden and in the region view', () => {
    drawn.frame.systemNames = false;
    const { unmount } = render(<StarMap {...props} model={named} homeId={1} />);
    wait(400);
    expect(screen.queryByText('Placid')).toBeNull();
    unmount();
    drawn.frame.systemNames = true;
    render(<StarMap {...props} model={{ ...named, regionView: true }} homeId={1} />);
    wait(400);
    expect(screen.queryByText('Placid')).toBeNull();
  });
});

describe('StarMap system menu', () => {
  const onSelect = vi.fn();
  const lastFrame = () => vi.mocked(renderFrame).mock.lastCall![1] as FrameState;
  const menuMap = (selectedId: number | null, mode?: MapViewMode) => (
    <StarMap
      model={model}
      view={mode}
      onViewChange={mode ? () => {} : undefined}
      layer={securityLayer}
      data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
      selectedId={selectedId}
      onSelect={onSelect}
      systemMenu={({ system }) => (
        <ContextMenuContent>
          <ContextMenuItem>{`Menu ${system.name}`}</ContextMenuItem>
        </ContextMenuContent>
      )}
    />
  );
  const canvasOf = (container: HTMLElement) => container.querySelector('canvas')!;
  const screenPoint = (id: number) => {
    const s = lastFrame().model.byId.get(id)!;
    const c = lastCamera();
    return { clientX: s.x * c.z + c.x, clientY: s.y * c.z + c.y };
  };

  beforeEach(() => {
    onSelect.mockClear();
    vi.mocked(renderFrame).mockClear();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('opens on a right-click for the system a tap there picks, without selecting it', async () => {
    const { container } = render(menuMap(null));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    const { clientX, clientY } = screenPoint(2);
    fireEvent.contextMenu(canvasOf(container), { clientX: clientX + 4, clientY });
    expect(await screen.findByRole('menuitem', { name: 'Menu S2' })).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('opens no menu over empty space', async () => {
    const { container } = render(menuMap(1));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    const { clientX, clientY } = screenPoint(1);
    fireEvent.contextMenu(canvasOf(container), { clientX: clientX + 40, clientY: clientY + 40 });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('picks the system where 3D places it', async () => {
    const { container } = render(menuMap(null, '3d'));
    await waitFor(() => expect(lastFrame().model).not.toBe(model));
    fireEvent.contextMenu(canvasOf(container), screenPoint(3));
    expect(await screen.findByRole('menuitem', { name: 'Menu S3' })).toBeInTheDocument();
  });

  it('opens for the selected system on Shift+F10', async () => {
    render(menuMap(1));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    fireEvent.keyDown(screen.getByRole('application'), { key: 'F10', shiftKey: true });
    expect(await screen.findByRole('menuitem', { name: 'Menu S1' })).toBeInTheDocument();
  });

  it('opens on a touch hold, and a hold that moves opens nothing', async () => {
    const { container } = render(menuMap(null));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    const canvas = canvasOf(container);
    const at = screenPoint(2);
    const touch = { pointerType: 'touch', isPrimary: true, pointerId: 1 };
    vi.useFakeTimers();
    fireEvent.pointerDown(canvas, { ...touch, ...at });
    fireEvent.pointerMove(canvas, { ...touch, clientX: at.clientX + 30, clientY: at.clientY });
    fireEvent.pointerUp(canvas, touch);
    act(() => vi.advanceTimersByTime(800));
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.pointerDown(canvas, { ...touch, ...at });
    act(() => vi.advanceTimersByTime(700));
    vi.useRealTimers();
    expect(await screen.findByRole('menuitem', { name: 'Menu S2' })).toBeInTheDocument();
    fireEvent.pointerUp(canvas, { ...touch, ...at });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('a hold on empty space opens nothing and still lets the finger pan', async () => {
    const { container } = render(menuMap(null));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    const canvas = canvasOf(container);
    const at = screenPoint(2);
    const empty = { clientX: at.clientX + 60, clientY: at.clientY + 60 };
    const moved = { clientX: empty.clientX + 40, clientY: empty.clientY };
    const touch = { pointerType: 'touch', isPrimary: true, pointerId: 1, buttons: 1 };
    const before = lastCamera();
    vi.useFakeTimers();
    fireEvent.pointerDown(canvas, { ...touch, ...empty });
    act(() => vi.advanceTimersByTime(800));
    fireEvent.pointerMove(canvas, { ...touch, ...moved });
    fireEvent.pointerUp(canvas, { ...touch, ...moved });
    vi.useRealTimers();
    expect(screen.queryByRole('menu')).toBeNull();
    await waitFor(() => expect(lastCamera().x).not.toBe(before.x));
  });

  it('keeps the zoom stack above the strip a bottom sheet covers, also after a scroll', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      return (
        this.hasAttribute('data-sheet')
          ? { top: sheetTop.value }
          : { top: 0, bottom: 300, height: 300 }
      ) as DOMRect;
    });
    sheetTop.value = 200;
    render(
      <StarMap
        model={model}
        layer={securityLayer}
        data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
        selectedId={1}
        onSelect={() => {}}
        cover="bottom"
      >
        <Sheet />
      </StarMap>
    );
    const stack = () =>
      screen.getByRole('button', { name: 'Zoom in' }).closest<HTMLElement>('[style*="bottom"]')!;
    expect(stack().style.bottom).toBe('108px');

    sheetTop.value = 250;
    fireEvent.scroll(window);
    expect(stack().style.bottom).toBe('58px');
  });
});
