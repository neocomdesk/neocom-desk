import { describe, expect, it } from 'vitest';
import {
  barNameShows,
  datedTicks,
  labelledTicks,
  STACK_BELOW_PX,
  timelineStacks,
} from './timelineGeometry';

describe('timelineStacks', () => {
  it('keeps the side label column until the chart is measured', () => {
    expect(timelineStacks(0, 1)).toBe(false);
  });

  it('stacks lane names above their bars in a phone-wide or quarter-wide card', () => {
    expect(timelineStacks(358, 1)).toBe(true);
    expect(timelineStacks(STACK_BELOW_PX - 1, 1)).toBe(true);
  });

  it('keeps the side label column in a half-width card and wider', () => {
    expect(timelineStacks(STACK_BELOW_PX, 1)).toBe(false);
    expect(timelineStacks(680, 1)).toBe(false);
  });

  it('stacks a wider card when the text size is raised', () => {
    expect(timelineStacks(560, 1)).toBe(false);
    expect(timelineStacks(560, 1.25)).toBe(true);
  });
});

describe('barNameShows', () => {
  it('names every bar until the plot is measured', () => {
    expect(barNameShows('Hobgoblin I ×10', 0, 1)).toBe(true);
  });

  it('names a bar the whole name fits', () => {
    expect(barNameShows('Efa VII', 60, 1)).toBe(true);
  });

  it('names a bar that holds three letters and an ellipsis', () => {
    expect(barNameShows('Helium Fuel Block', 40, 1)).toBe(true);
  });

  it('leaves a bar too narrow for three letters unnamed rather than one letter and an ellipsis', () => {
    expect(barNameShows('Helium Fuel Block', 22, 1)).toBe(false);
    expect(barNameShows('Efa IV', 18, 1)).toBe(false);
  });

  it('names a short name in full when it fits, however short', () => {
    expect(barNameShows('IV', 30, 1)).toBe(true);
  });

  it('needs a wider bar when the text size is raised', () => {
    expect(barNameShows('Helium Fuel Block', 40, 1.25)).toBe(false);
  });
});

describe('labelledTicks', () => {
  const DAY = 86_400_000;
  const days = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ atMs: (i + 1) * DAY, label: `Dec ${i + 1}` }));
  const axis = { from: 0, to: 16 * DAY };

  it('labels every tick until the plot is measured', () => {
    expect(labelledTicks(days(15), axis, 0, 1)).toHaveLength(15);
  });

  it('labels every tick that has room on a wide plot', () => {
    expect(labelledTicks(days(15), axis, 1200, 1)).toHaveLength(15);
  });

  it('labels every few ticks at an even stride when a phone-wide plot has no room', () => {
    const shown = labelledTicks(days(15), axis, 340, 1);
    expect(shown.map((tick) => tick.label)).toEqual([
      'Dec 1',
      'Dec 4',
      'Dec 7',
      'Dec 10',
      'Dec 13',
    ]);
  });

  it('thins further when the text size is raised', () => {
    expect(labelledTicks(days(15), axis, 340, 1.5).length).toBeLessThan(5);
  });
});

describe('datedTicks', () => {
  const DAY = 86_400_000;
  const ticks = Array.from({ length: 7 }, (_, i) => ({
    atMs: (i + 1) * DAY,
    label: 'Fri',
    datedLabel: `Fri, Dec ${i + 21}`,
  }));
  const axis = { from: 0, to: 8 * DAY };

  it('adds the date to each label when every one has room', () => {
    expect(datedTicks(ticks, axis, 1000, 1).map((tick) => tick.label)).toEqual(
      ticks.map((tick) => tick.datedLabel)
    );
  });

  it('keeps the short labels when a dated one would reach the next', () => {
    expect(datedTicks(ticks, axis, 360, 1).map((tick) => tick.label)).toEqual(
      ticks.map((tick) => tick.label)
    );
  });

  it('keeps the short labels when the last dated one would run off the plot', () => {
    const late = [{ atMs: 7 * DAY, label: 'Fri', datedLabel: 'Fri, Dec 21' }];
    expect(datedTicks(late, axis, 400, 1)[0]!.label).toBe('Fri');
  });

  it('keeps the short labels until the plot is measured, and drops the date at larger text', () => {
    expect(datedTicks(ticks, axis, 0, 1)[0]!.label).toBe('Fri');
    expect(datedTicks(ticks, axis, 640, 1)[0]!.label).toBe('Fri, Dec 21');
    expect(datedTicks(ticks, axis, 640, 1.5)[0]!.label).toBe('Fri');
  });
});
