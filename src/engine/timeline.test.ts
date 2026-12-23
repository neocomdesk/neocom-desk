import { describe, expect, it } from 'vitest';
import { HOUR_MS as HOUR } from '@/lib/age';
import {
  downtimeWindows,
  packLane,
  spanInWindow,
  spanProgress,
  type TimelineSpan,
} from './timeline';

const NOW = Date.UTC(2026, 10, 29, 8, 0, 0);
const WINDOW = { fromMs: NOW - 2 * HOUR, toMs: NOW + 48 * HOUR };

const span = (key: string, atHours: number, startHours?: number): TimelineSpan => ({
  key,
  label: key,
  atMs: NOW + atHours * HOUR,
  ...(startHours === undefined ? {} : { startMs: NOW + startHours * HOUR }),
});

describe('packLane', () => {
  it('drops clocks that end before the window or start after it', () => {
    const packed = packLane([span('gone', -5), span('later', 60), span('on', 70, -10)], WINDOW);
    expect(packed.marks.map((mark) => mark.key)).toEqual(['on']);
  });

  it('stacks clocks that overlap in time onto separate rows', () => {
    const lane = packLane([span('a', 10, -4), span('b', 20, 2), span('c', 30, 12)], WINDOW);
    expect(lane.marks.map((mark) => [mark.key, mark.row])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 0],
    ]);
    expect(lane.rows).toBe(2);
  });

  it('draws a start that is not before the deadline as a bare deadline', () => {
    const lane = packLane([span('bad', 1, 2)], WINDOW);
    expect(lane.marks[0]).not.toHaveProperty('startMs');
  });

  it('gives a deadline with no start a little room so two at once do not cover each other', () => {
    const lane = packLane([span('a', 10), span('b', 10.2)], WINDOW);
    expect(lane.marks.map((mark) => mark.row)).toEqual([0, 1]);
  });

  it('keeps the clocks that finish soonest when the rows run out', () => {
    const lane = packLane(
      [span('a', 40, -72), span('b', 41, -70), span('c', 42, -60), span('d', 2, -1)],
      WINDOW,
      3
    );
    expect(lane.marks.map((mark) => mark.key)).toEqual(['d', 'a', 'b']);
    expect(lane.rows).toBe(3);
    expect(lane.hidden).toBe(1);
  });

  it('packs one lane, and an empty one stays as zero rows', () => {
    expect(packLane([], WINDOW)).toEqual({ marks: [], rows: 0, hidden: 0 });
    expect(packLane([span('a', 5, -6), span('b', 4, -1)], WINDOW, 1)).toMatchObject({
      rows: 1,
      hidden: 1,
    });
  });

  it('keeps a moment on the row of a bar that starts at it', () => {
    const packed = packLane([span('arrives', 5), span('minable', 29, 5)], WINDOW);
    expect(packed.rows).toBe(1);
    expect(packed.marks.map((m) => m.row)).toEqual([0, 0]);
  });

  it('keeps back-to-back bars on one row when their times overlap by a few seconds', () => {
    const second = 1 / 3600;
    const packed = packLane([span('II', 5, 3), span('III', 14, 5 - second)], WINDOW);
    expect(packed.marks.map((m) => m.row)).toEqual([0, 0]);
    const real = packLane([span('II', 5, 3), span('III', 14, 5 - 60 * second)], WINDOW);
    expect(real.marks.map((m) => m.row)).toEqual([0, 1]);
  });

  it('still stacks a moment just off a bar start', () => {
    expect(packLane([span('fleet', 5.5), span('minable', 29, 5)], WINDOW).rows).toBe(2);
  });
});

describe('spanInWindow', () => {
  it('holds a span that ends in the window, or started before it ends', () => {
    expect(spanInWindow(span('a', 5), WINDOW)).toBe(true);
    expect(spanInWindow({ atMs: WINDOW.fromMs - 1 }, WINDOW)).toBe(false);
    expect(spanInWindow({ atMs: WINDOW.toMs + HOUR }, WINDOW)).toBe(false);
  });
});

describe('downtimeWindows', () => {
  it('marks 11:00 to 11:15 EVE time each day the window touches', () => {
    expect(downtimeWindows({ fromMs: NOW, toMs: NOW + 30 * HOUR })).toEqual([
      { fromMs: Date.UTC(2026, 10, 29, 11), toMs: Date.UTC(2026, 10, 29, 11, 15) },
      { fromMs: Date.UTC(2026, 10, 30, 11), toMs: Date.UTC(2026, 10, 30, 11, 15) },
    ]);
  });

  it('includes a downtime already under way at the start', () => {
    const start = Date.UTC(2026, 10, 29, 11, 5);
    expect(downtimeWindows({ fromMs: start, toMs: start + HOUR })).toEqual([
      { fromMs: Date.UTC(2026, 10, 29, 11), toMs: Date.UTC(2026, 10, 29, 11, 15) },
    ]);
  });
});

describe('spanProgress', () => {
  it('is the elapsed share of a clock with a start', () => {
    expect(spanProgress(span('j', 2, -6), NOW)).toEqual({ fraction: 0.75, basis: 'elapsed' });
  });

  it('is how far into the last 24 hours before a bare deadline we are', () => {
    expect(spanProgress(span('e', 6), NOW)).toEqual({ fraction: 0.75, basis: 'day' });
  });

  it('stays between 0 and 1', () => {
    expect(spanProgress(span('far', 90), NOW).fraction).toBe(0);
    expect(spanProgress(span('past', -1), NOW).fraction).toBe(1);
  });
});
