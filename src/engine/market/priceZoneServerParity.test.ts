import { describe, expect, it } from 'vitest';
import { readZone } from '../../../functions/src/priceZoneRule';
import { readPriceZone } from './priceZones';

const DAY = 86_400_000;
const NOW = Date.parse('2027-01-01T12:00:00Z');

const history = (days: number, latest: number, lag = 1) =>
  Array.from({ length: days }, (_, i) => ({
    date: new Date(NOW - (i + lag) * DAY).toISOString().slice(0, 10),
    average: i === 0 ? latest : 100 + (i % 3),
    highest: 110,
    lowest: 90,
    orderCount: 1,
    volume: 1,
  }));

describe('the server reads a Price Zone as the app does', () => {
  it.each([
    ['low', history(60, 60)],
    ['high', history(60, 150)],
    ['usual', history(60, 101)],
    ['at the low edge', history(60, 80.8)],
    ['at the high edge', history(60, 121.2)],
    ['too thin', history(29, 60)],
    ['stale', history(60, 60, 4)],
    ['older than the window', history(200, 60)],
  ])('%s', (_name, points) => {
    const app = readPriceZone(points, NOW);
    expect(readZone(points, NOW)).toEqual(app ? { state: app.state, pct: app.pct } : null);
  });
});
