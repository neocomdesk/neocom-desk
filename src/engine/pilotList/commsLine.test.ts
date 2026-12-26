import { describe, expect, it } from 'vitest';
import { capLists, COMMS_MAX_CHARS, eveClock } from './commsLine';

const render = ([ships, names]: number[]) =>
  `${Array.from({ length: ships }, (_, i) => `Ship${i}`).join(', ')}|${Array.from(
    { length: names },
    (_, i) => `Pilot Number ${i}`
  ).join(', ')}`;

describe('capLists', () => {
  it('leaves a short line alone', () => {
    expect(capLists([2, 1], render, COMMS_MAX_CHARS)).toBe(render([2, 1]));
  });

  it('shortens the longest list until the line fits', () => {
    const line = capLists([40, 40], render, COMMS_MAX_CHARS);
    expect(line.length).toBeLessThanOrEqual(400);
    expect(line.length).toBeGreaterThan(350);
    expect(line).toContain('Ship0');
    expect(line).toContain('Pilot Number 0');
  });

  it('never drops a list entirely', () => {
    expect(capLists([5, 5], render, 1)).toBe(render([1, 1]));
  });
});

describe('eveClock', () => {
  it('reads the time in EVE time (UTC)', () => {
    expect(eveClock(Date.UTC(2026, 11, 25, 19, 4, 59))).toBe('19:04');
  });
});
