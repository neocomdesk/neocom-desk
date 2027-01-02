import { describe, expect, it } from 'vitest';
import {
  LABEL_HEIGHT,
  labelMarks,
  labelOrder,
  placeLabels,
  roomForNames,
  type LabelCandidate,
} from './labels';

const label = (id: number, x: number, y: number, strong = false, width = 40) => ({
  id,
  x,
  y,
  width,
  strong,
});

describe('placeLabels', () => {
  it('places every label that fits, skipping one that would overlap a placed one', () => {
    const placed = placeLabels([label(1, 0, 0), label(2, 10, 2), label(3, 0, 100)]);
    expect(placed.map((p) => p.id)).toEqual([1, 3]);
  });

  it('moves a clashing strong label down a line instead of dropping it', () => {
    const placed = placeLabels([label(1, 0, 0, true), label(2, 10, 2, true)]);
    expect(placed).toMatchObject([
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 10, y: 2 + LABEL_HEIGHT - 1 },
    ]);
  });

  it('keeps labels far apart in separate grid cells and checks across cell edges', () => {
    const placed = placeLabels([label(1, 60, 0, false, 10), label(2, 65, 0, false, 10)]);
    expect(placed.map((p) => p.id)).toEqual([1]);
  });

  it('skips a label that would sit under a blocked box', () => {
    const blocked = [{ x: 100, y: -20, w: 50, h: 40 }];
    expect(placeLabels([label(1, 80, 0), label(2, 0, 0)], blocked).map((p) => p.id)).toEqual([2]);
  });

  it('falls back to the short width, marked short, when the full label fits nowhere', () => {
    const blocked = [{ x: 60, y: -30, w: 50, h: 60 }];
    const noted: LabelCandidate = { ...label(1, 0, 0, true, 100), shortWidth: 40 };
    expect(placeLabels([noted], blocked)).toMatchObject([{ id: 1, width: 40, short: true }]);
    expect(placeLabels([noted])).toMatchObject([{ id: 1, width: 100 }]);
    expect(placeLabels([noted])[0].short).toBeUndefined();
  });

  it('moves a label with a left side there before dropping it a line', () => {
    const blocked = [{ x: 110, y: -10, w: 50, h: 20 }];
    const sided = { ...label(1, 108, 0, true), leftX: 92 };
    expect(placeLabels([sided], blocked)).toMatchObject([{ id: 1, x: 52, y: 0 }]);
  });

  it('shortens a level label rather than move it off its mark', () => {
    const blocked = [
      { x: 110, y: -5, w: 50, h: 10 },
      { x: 40, y: -5, w: 30, h: 10 },
    ];
    const level = { ...label(1, 108, 0), leftX: 92, level: true, shortWidth: 15 };
    expect(placeLabels([level], blocked)).toMatchObject([{ x: 77, y: 0, short: true }]);
  });

  it('covers a quiet dot with the short label where the full one still fits nowhere', () => {
    const blocked = [
      { x: 60, y: -30, w: 50, h: 60 },
      { x: -10, y: -30, w: 20, h: 60, soft: true },
    ];
    const over = { ...label(1, 0, 0, true, 100), shortWidth: 40, overDots: 'last' as const };
    expect(placeLabels([over], blocked)).toMatchObject([{ id: 1, width: 40, short: true }]);
  });

  it('covers a quiet dot rather than drop a label that may, but never a blocked one', () => {
    const everywhere = [{ x: -200, y: -200, w: 400, h: 400 }];
    const quiet = [{ ...everywhere[0], soft: true }];
    const over = { ...label(1, 0, 0, true), overDots: 'last' as const };
    expect(placeLabels([label(1, 0, 0, true)], quiet)).toEqual([]);
    expect(placeLabels([over], quiet)).toMatchObject([{ id: 1, x: 0, y: 0 }]);
    expect(placeLabels([over], everywhere)).toEqual([]);
  });

  it('covers a quiet dot before shortening a label that asks to', () => {
    const quiet = [{ x: -200, y: -200, w: 400, h: 400, soft: true }];
    const wall = { x: 30, y: -50, w: 20, h: 100 };
    const full = { ...label(1, 0, 0, true), shortWidth: 10, overDots: 'first' as const };
    expect(placeLabels([full], quiet)).toEqual([full]);
    expect(placeLabels([full], [...quiet, wall])).toMatchObject([{ width: 10, short: true }]);
  });

  it('keeps only the labels that ask for it off a whole circle', () => {
    const circle = [{ x: 20, y: -10, w: 20, h: 20, circle: true }];
    expect(placeLabels([label(1, 0, 0)], circle)).toHaveLength(1);
    expect(placeLabels([{ ...label(1, 0, 0), clearCircles: true }], circle)).toEqual([]);
  });

  it('collides a tall label by its own height', () => {
    const tall = { ...label(1, 0, 0, false, 80), height: 26 };
    expect(placeLabels([tall, label(2, 10, 18)]).map((p) => p.id)).toEqual([1]);
    expect(placeLabels([label(1, 0, 0, false, 80), label(2, 10, 18)]).map((p) => p.id)).toEqual([
      1, 2,
    ]);
  });
});

describe('roomForNames', () => {
  it('allows names while the systems on screen leave enough area each', () => {
    expect(roomForNames(400, { width: 1440, height: 800 })).toBe(true);
    expect(roomForNames(2000, { width: 1440, height: 800 })).toBe(false);
  });
});

describe('labelOrder', () => {
  const rank = new Map([
    [5, 1],
    [2, 0],
  ]);
  const zoom = new Set([4, 5]);
  const visible = [1, 2, 3, 4, 5];

  it('names ranked systems first, then zoom systems, then the rest when there is room', () => {
    expect(labelOrder(visible, rank, zoom, true)).toEqual({ important: [2, 5], rest: [4, 1, 3] });
  });

  it('drops the rest, zoom systems included, when there is no room for names', () => {
    expect(labelOrder(visible, rank, zoom, false)).toEqual({ important: [2, 5], rest: [] });
  });
});

describe('labelMarks', () => {
  it('ranks the selection, then overlay names, then neighbours and hover, first rank wins', () => {
    const { rank } = labelMarks({
      selectedId: 1,
      neighbourIds: [2, 3],
      hoverId: 4,
      sources: [{ labelIds: [3, 1] }],
    });
    expect([...rank]).toEqual([
      [1, 0],
      [3, 1],
      [2, 2],
      [4, 2],
    ]);
  });

  it('keeps the widest gap per name and every note', () => {
    const { gap, notes } = labelMarks({
      selectedId: null,
      neighbourIds: [],
      hoverId: null,
      sources: [
        { labelIds: [7], labelGap: 4 },
        { labelIds: [7, 8], labelGap: 6, labelNotes: new Map([[8, 'Thera']]) },
      ],
    });
    expect([...gap]).toEqual([
      [7, 6],
      [8, 6],
    ]);
    expect(notes.get(8)).toBe('Thera');
  });

  it('adds a focus note only to the hovered and selected systems, after any label note', () => {
    const { notes } = labelMarks({
      selectedId: 2,
      neighbourIds: [],
      hoverId: 8,
      sources: [
        { labelIds: [8], labelNotes: new Map([[8, 'Thera']]) },
        {
          focusNotes: new Map([
            [2, 'safe spot'],
            [8, 'gate camp'],
            [9, 'unseen'],
          ]),
        },
      ],
    });
    expect([...notes]).toEqual([
      [8, 'Thera · gate camp'],
      [2, 'safe spot'],
    ]);
  });

  it('adds a focus note once when the hovered system is also selected', () => {
    const { notes } = labelMarks({
      selectedId: 2,
      neighbourIds: [],
      hoverId: 2,
      sources: [{ focusNotes: new Map([[2, 'safe spot']]) }],
    });
    expect(notes.get(2)).toBe('safe spot');
  });

  it('leaves ranks and gaps unchanged by focus notes', () => {
    const input = {
      selectedId: 1,
      neighbourIds: [2, 3],
      hoverId: 4,
      sources: [{ labelIds: [3], labelGap: 4 }],
    };
    const without = labelMarks(input);
    const withNotes = labelMarks({
      ...input,
      sources: [
        ...input.sources,
        {
          focusNotes: new Map([
            [4, 'camp'],
            [5, 'x'],
          ]),
        },
      ],
    });
    expect(withNotes.rank).toEqual(without.rank);
    expect(withNotes.gap).toEqual(without.gap);
  });
});

describe('placeLabels kinds', () => {
  it('hands back each placed candidate with its own fields', () => {
    const region = { ...label(10000002, 0, 0), kind: 'region' as const, text: 'THE FORGE' };
    expect(placeLabels([region])[0]).toMatchObject({ kind: 'region', text: 'THE FORGE' });
  });
});

describe('labelOrder ties', () => {
  it('places equally ranked names in the order they were asked for', () => {
    const rank = new Map([
      [3, 1],
      [1, 1],
      [2, 0],
    ]);
    expect(labelOrder([1, 2, 3, 4], rank, new Set(), false).important).toEqual([2, 3, 1]);
  });
});
