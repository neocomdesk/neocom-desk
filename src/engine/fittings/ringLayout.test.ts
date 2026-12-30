import { describe, expect, it } from 'vitest';
import {
  RING_GAUGES,
  RING_GAUGE_RADIUS,
  RING_INNER_RADIUS,
  RING_OUTER_RADIUS,
  RING_VIEWER_CONTROLS_SIZE,
  ringViewerControlsBottom,
  cardPlacementFor,
  cardSideFor,
  RING_POSITIONS,
  RING_SLOT_RADIUS,
  RING_TILE,
  RING_VIEW,
  arcPath,
  buildRingSlots,
  hardpointGlyphAngle,
  hardpointPipAngles,
  ringGhostIndices,
  ringPoint,
  ringRackButtonAngle,
  sectorPath,
  type RingRack,
  ringSlotAngle,
  ringSlotAngles,
} from './ringLayout';
import type { Fitting } from './types';

const fitting: Fitting = {
  name: 'T',
  shipTypeId: 1,
  modules: [
    { slot: 'high', slotIndex: 0, typeId: 10, state: 'active' },
    { slot: 'high', slotIndex: 2, typeId: 11, state: 'online' },
    { slot: 'rig', slotIndex: 0, typeId: 12, state: 'online' },
  ],
  drones: [],
  cargo: [],
};

describe('buildRingSlots', () => {
  it('fills the hull layout with empty slots around the fitted ones', () => {
    const slots = buildRingSlots(fitting, { high: 4, medium: 2, low: 0, rig: 3, subsystem: 0 });
    const high = slots.filter((s) => s.rack === 'high');
    expect(high.map((s) => s.module?.typeId)).toEqual([10, undefined, 11, undefined]);
    expect(slots.filter((s) => s.rack === 'medium')).toHaveLength(2);
    expect(slots.filter((s) => s.rack === 'rig').map((s) => s.module?.typeId)).toEqual([
      12,
      undefined,
      undefined,
    ]);
  });

  it('shows only the fitted slots (through the highest index) before the layout is known', () => {
    const slots = buildRingSlots(fitting, null);
    expect(slots.filter((s) => s.rack === 'high')).toHaveLength(3);
    expect(slots.filter((s) => s.rack === 'medium')).toHaveLength(0);
  });

  it('never drops a fitted module the layout says has no slot', () => {
    const slots = buildRingSlots(fitting, { high: 1, medium: 0, low: 0, rig: 0, subsystem: 0 });
    expect(slots.filter((s) => s.rack === 'high')).toHaveLength(3);
  });

  it('renders subsystem slots for a T3 hull', () => {
    const slots = buildRingSlots(fitting, { high: 0, medium: 0, low: 0, rig: 0, subsystem: 5 });
    expect(slots.filter((s) => s.rack === 'subsystem')).toHaveLength(5);
  });
});

describe('ringSlotAngle', () => {
  const angles = (rack: 'high' | 'medium' | 'low' | 'rig') =>
    Array.from({ length: RING_POSITIONS[rack] }, (_, index) => ringSlotAngle(rack, index));

  it('fills each rack clockwise from its first position', () => {
    for (const rack of ['high', 'medium', 'low', 'rig'] as const) {
      const list = angles(rack);
      for (let i = 1; i < list.length; i++) expect(list[i]).toBeGreaterThan(list[i - 1]);
    }
  });

  it('puts highs across the top, mids down the right, lows along the bottom, rigs on the left', () => {
    for (const a of angles('high')) {
      expect(a).toBeGreaterThan(-60);
      expect(a).toBeLessThan(35);
    }
    for (const a of angles('medium')) {
      expect(a).toBeGreaterThan(45);
      expect(a).toBeLessThan(135);
    }
    for (const a of angles('low')) {
      expect(a).toBeGreaterThan(150);
      expect(a).toBeLessThan(240);
    }
    for (const a of angles('rig')) {
      expect(a).toBeGreaterThan(-105);
      expect(a).toBeLessThan(-75);
    }
  });

  it('never lets two racks overlap', () => {
    const order = [angles('rig'), angles('high'), angles('medium'), angles('low')];
    for (let i = 1; i < order.length; i++) {
      expect(Math.min(...order[i])).toBeGreaterThan(Math.max(...order[i - 1]));
    }
    expect(Math.min(...angles('rig')) + 360).toBeGreaterThan(Math.max(...angles('low')));
  });

  it('keeps neighbouring tiles apart even at their inner corners, where the ring is tightest', () => {
    const inner = RING_SLOT_RADIUS - RING_TILE / 2;
    const a = ringPoint(ringSlotAngle('high', 3), inner);
    const b = ringPoint(ringSlotAngle('high', 4), inner);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(RING_TILE + 2);
  });

  it('seats every tile inside the band', () => {
    expect(RING_SLOT_RADIUS - RING_TILE / 2).toBeGreaterThanOrEqual(RING_INNER_RADIUS);
    expect(RING_SLOT_RADIUS + RING_TILE / 2).toBeLessThanOrEqual(RING_OUTER_RADIUS);
  });
});

describe('ringSlotAngles', () => {
  const tactical = { high: 7, medium: 5, low: 4, rig: 3, subsystem: 0 };
  const t3 = { high: 6, medium: 5, low: 6, rig: 3, subsystem: 4 };
  const RING_ORDER = ['rig', 'subsystem', 'high', 'medium', 'low'] as const;
  const clockwise = (angles: Record<string, number[]>) => {
    const list = RING_ORDER.flatMap((rack) => angles[rack]);
    return list.map((a, i) => (i > 0 && a < list[0] ? a + 360 : a));
  };
  const steps = (list: number[]) => list.slice(1).map((a, i) => a - list[i]);
  const innerChord = (degrees: number) =>
    2 * (RING_SLOT_RADIUS - RING_TILE / 2) * Math.sin((degrees * Math.PI) / 360);

  it('leaves a hull without subsystems exactly where the racks always sat', () => {
    const angles = ringSlotAngles(tactical);
    for (const rack of ['high', 'medium', 'low', 'rig'] as const) {
      expect(angles[rack]).toEqual(
        Array.from({ length: tactical[rack] }, (_, index) => ringSlotAngle(rack, index))
      );
    }
    expect(angles.subsystem).toEqual([]);
  });

  it('puts a T3’s subsystems on the band between the rigs and the highs', () => {
    const list = clockwise(ringSlotAngles(t3));
    for (let i = 1; i < list.length; i++) expect(list[i]).toBeGreaterThan(list[i - 1]);
    expect(list[0] + 360).toBeGreaterThan(list[list.length - 1]);
  });

  it('keeps a T3’s highs centred over the top, as every hull’s are', () => {
    const highs = ringSlotAngles(t3).high;
    expect((highs[0] + highs[highs.length - 1]) / 2).toBeCloseTo(-15, 6);
  });

  it('closes a T3’s racks to one empty position apart, the spare room left between the lows and rigs', () => {
    const angles = ringSlotAngles({ high: 5, medium: 5, low: 3, rig: 3, subsystem: 4 });
    for (const rack of RING_ORDER) {
      for (const step of steps(angles[rack])) expect(step).toBeCloseTo(12, 6);
    }
    const list = clockwise(angles);
    const gaps = steps(list).filter((s) => s > 12.5);
    expect(gaps).toHaveLength(4);
    for (const gap of gaps) expect(gap).toBeCloseTo(24, 6);
    expect(list[0] + 360 - list[list.length - 1]).toBeGreaterThan(24);
  });

  it('puts a bare T3 hull’s subsystems on the left, before any subsystem gives it highs', () => {
    const subsystems = ringSlotAngles({
      high: 0,
      medium: 0,
      low: 0,
      rig: 3,
      subsystem: 4,
    }).subsystem;
    expect((subsystems[0] + subsystems[subsystems.length - 1]) / 2).toBeCloseTo(-90, 6);
  });

  it('gives a rack with no slots no gap', () => {
    const angles = ringSlotAngles({ ...t3, rig: 0 });
    expect(angles.rig).toEqual([]);
    const list = clockwise(angles);
    expect(
      [...steps(list), list[0] + 360 - list[list.length - 1]].filter((s) => s > 12.5)
    ).toHaveLength(4);
  });

  it('squeezes the gaps, then the pitch, before letting any T3 tiles overlap', () => {
    const crowded = { high: 7, medium: 6, low: 7, rig: 3, subsystem: 4 };
    const list = clockwise(ringSlotAngles(crowded));
    const all = [...steps(list), list[0] + 360 - list[list.length - 1]];
    expect(all.reduce((sum, s) => sum + s, 0)).toBeCloseTo(360, 6);
    for (const step of all) expect(innerChord(step)).toBeGreaterThanOrEqual(RING_TILE);
  });
});

describe('ringGhostIndices', () => {
  it('lists the positions a rack has beyond the hull’s own slots', () => {
    expect(ringGhostIndices('high', 5)).toEqual([5, 6, 7]);
    expect(ringGhostIndices('rig', 3)).toEqual([]);
    expect(ringGhostIndices('medium', 0)).toHaveLength(8);
  });

  it('has none past a rack a hull overfills', () => {
    expect(ringGhostIndices('rig', 4)).toEqual([]);
  });
});

describe('ringPoint', () => {
  it('measures clockwise from 12 o’clock around the centre', () => {
    const top = ringPoint(0, 10);
    expect(top.x).toBeCloseTo(0, 6);
    expect(top.y).toBeCloseTo(-10, 6);
    const right = ringPoint(90, 10);
    expect(right.x).toBeCloseTo(10, 6);
    expect(right.y).toBeCloseTo(0, 6);
  });
});

describe('RING_GAUGES', () => {
  const span = (gauge: { from: number; to: number }) =>
    [Math.min(gauge.from, gauge.to), Math.max(gauge.from, gauge.to)] as const;

  it('starts CPU and powergrid together at the lower right and runs them apart', () => {
    expect(Math.abs(RING_GAUGES.cpu.from - RING_GAUGES.powergrid.from)).toBeLessThanOrEqual(4);
    expect(RING_GAUGES.cpu.from).toBeGreaterThan(RING_GAUGES.cpu.to);
    expect(RING_GAUGES.powergrid.from).toBeLessThan(RING_GAUGES.powergrid.to);
    expect(RING_GAUGES.cpu.from).toBeGreaterThan(90);
    expect(RING_GAUGES.cpu.from).toBeLessThan(180);
  });

  it('keeps calibration short, on the left', () => {
    const { from, to } = RING_GAUGES.calibration;
    expect(to - from).toBeLessThanOrEqual(60);
    expect(from).toBeLessThan(-90);
    expect(to).toBeGreaterThan(-90);
  });

  it('never lets two gauges overlap', () => {
    const spans = Object.values(RING_GAUGES)
      .map((gauge) => span(gauge).map((a) => (a + 360) % 360))
      .map(([a, b]) => (a <= b ? [a, b] : [a, b + 360]))
      .sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBeGreaterThan(spans[i - 1][1]);
  });

  it('draws the rim inside the view box', () => {
    expect(RING_GAUGE_RADIUS).toBeGreaterThan(RING_OUTER_RADIUS);
    expect(RING_GAUGE_RADIUS + 8).toBeLessThanOrEqual(RING_VIEW / 2);
  });
});

describe('ringRackButtonAngle', () => {
  it('sits one half-gap before the first slot of a rack', () => {
    expect(ringRackButtonAngle(48)).toBe(37.5);
  });

  it('lands midway between the last position of one rack and the first of the next', () => {
    const last = (rack: RingRack) => ringSlotAngle(rack, RING_POSITIONS[rack] - 1);
    const racks: RingRack[] = ['rig', 'high', 'medium', 'low'];
    for (let i = 1; i < 3; i++) {
      const before = last(racks[i - 1]);
      const first = ringSlotAngle(racks[i], 0);
      expect(ringRackButtonAngle(first)).toBeCloseTo((before + first) / 2, 5);
    }
  });
});

describe('ringViewerControlsBottom', () => {
  it('keeps the 3D viewer buttons inside the clear circle, clear of the slot band', () => {
    const disc = RING_OUTER_RADIUS + 6;
    const bottom = ringViewerControlsBottom(disc);
    const { width, height } = RING_VIEWER_CONTROLS_SIZE;
    for (const x of [-width / 2, width / 2]) {
      for (const up of [bottom, bottom + height]) {
        expect(Math.hypot(x, disc - up)).toBeLessThan(RING_INNER_RADIUS);
      }
    }
  });
});

describe('arcPath', () => {
  it('draws clockwise when the angle grows, counter-clockwise when it shrinks', () => {
    expect(arcPath(0, 90, 10, 0, 0)).toBe('M0.0 -10.0A10 10 0 0 1 10.0 0.0');
    expect(arcPath(90, 0, 10, 0, 0)).toBe('M10.0 0.0A10 10 0 0 0 0.0 -10.0');
  });

  it('takes the long way round past half a turn, offset to the centre given', () => {
    expect(arcPath(0, 270, 10, 5, 5)).toBe('M5.0 -5.0A10 10 0 1 1 -5.0 5.0');
  });
});

describe('hardpointPipAngles', () => {
  it('runs turrets out left from 12 o’clock and launchers out right', () => {
    const turrets = hardpointPipAngles('turret', 3);
    const launchers = hardpointPipAngles('launcher', 2);
    expect(turrets).toHaveLength(3);
    expect(launchers).toHaveLength(2);
    for (const angle of turrets) expect(angle).toBeLessThan(0);
    for (const angle of launchers) expect(angle).toBeGreaterThan(0);
    expect(turrets[0]).toBeGreaterThan(turrets[1]);
    expect(launchers[0]).toBeLessThan(launchers[1]);
  });

  it('fits eight of each in the top gap, clear of the calibration and CPU scales', () => {
    const all = [...hardpointPipAngles('turret', 8), ...hardpointPipAngles('launcher', 8)];
    for (const angle of all) {
      expect(angle).toBeGreaterThan(RING_GAUGES.calibration.to);
      expect(angle).toBeLessThan(RING_GAUGES.cpu.to);
    }
  });
});

describe('hardpointGlyphAngle', () => {
  it('puts each kind’s glyph on its own side, between 12 o’clock and its first pip', () => {
    const turret = hardpointGlyphAngle('turret');
    const launcher = hardpointGlyphAngle('launcher');
    expect(turret).toBeLessThan(0);
    expect(launcher).toBeGreaterThan(0);
    expect(turret).toBeGreaterThan(hardpointPipAngles('turret', 1)[0]);
    expect(launcher).toBeLessThan(hardpointPipAngles('launcher', 1)[0]);
  });

  it('leaves a glyph’s width clear on both sides: of the other glyph and of the first pip', () => {
    const launcher = hardpointGlyphAngle('launcher');
    expect(launcher * 2).toBeGreaterThanOrEqual(3.3 + 2);
    expect(hardpointPipAngles('launcher', 1)[0] - launcher).toBeGreaterThanOrEqual(
      (2.6 + 1.8) / 2 + 1
    );
  });
});

describe('sectorPath', () => {
  it('traces a quarter ring: out along the top, in along the right edge, back by the inner arc', () => {
    expect(sectorPath(0, 0, 45, 5, 10, 90)).toBe(
      'M0.0 -10.0A10 10 0 0 1 10.0 0.0L5.0 0.0A5 5 0 0 0 0.0 -5.0Z'
    );
  });
});

describe('cardSideFor', () => {
  it('puts a slot card on the outer side of the ring', () => {
    expect(cardSideFor(0)).toBe('top');
    expect(cardSideFor(-15)).toBe('top');
    expect(cardSideFor(90)).toBe('right');
    expect(cardSideFor(180)).toBe('bottom');
    expect(cardSideFor(-90)).toBe('left');
    expect(cardSideFor(-135)).toBe('left');
  });
});

describe('cardPlacementFor', () => {
  it('opens the card sideways, away from the ring centre', () => {
    expect(cardPlacementFor(75).side).toBe('right');
    expect(cardPlacementFor(285).side).toBe('left');
    expect(cardPlacementFor(-15).side).toBe('left');
  });

  it('grows the card away from the buttons on the slot’s inner side', () => {
    expect(cardPlacementFor(-15).align).toBe('end');
    expect(cardPlacementFor(15).align).toBe('end');
    expect(cardPlacementFor(180).align).toBe('start');
  });
});
