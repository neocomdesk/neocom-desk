import { describe, it, expect } from 'vitest';
import { eveClock, hoursLabel } from './coloniesFormat';

describe('eveClock', () => {
  it('reads the day and time in EVE time (UTC), whatever zone the browser is in', () => {
    expect(eveClock(Date.parse('2026-10-07T02:00:00Z'))).toBe('Wed 02:00');
    expect(eveClock(Date.parse('2026-10-08T18:05:00Z'))).toBe('Thu 18:05');
  });
});

describe('hoursLabel', () => {
  it('uses hours under two days and days beyond', () => {
    expect(hoursLabel(6)).toBe('6 h');
    expect(hoursLabel(47.4)).toBe('47 h');
    expect(hoursLabel(47.6)).toBe('2 d');
    expect(hoursLabel(50)).toBe('2 d 2 h');
    expect(hoursLabel(72)).toBe('3 d');
  });
});
