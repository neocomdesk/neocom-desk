import { describe, expect, it } from 'vitest';
import { buildHubFillRollup, HUB_FILL_DAYS, MIN_DAY_SPAN_MINUTES } from './hubFillRollup.js';
import type { HubActivityDay, StoredSide } from './hubOrderActivity.js';

function side(fillUnits: number, fillIsk: number, reprices = 0): StoredSide {
  return [fillUnits, fillIsk, fillUnits > 0 ? 1 : 0, reprices, 0, 0, 5, 500];
}

function day(date: string, types: HubActivityDay['types'], spanMinutes = 1440): HubActivityDay {
  return { stationId: 60003760, day: date, lastAsOf: 1, pairs: 48, spanMinutes, types };
}

const week = (types: HubActivityDay['types']): HubActivityDay[] =>
  Array.from({ length: HUB_FILL_DAYS }, (_, i) => day(`2026-12-${31 - i}`, types));

describe('buildHubFillRollup', () => {
  it('sums seven days of fills and re-prices, without vanished orders', () => {
    const rollup = buildHubFillRollup(60003760, week({ 34: [side(10, 50, 2), side(4, 12, 1)] }));
    expect(rollup).toEqual({
      stationId: 60003760,
      from: '2026-12-25',
      to: '2026-12-31',
      spanMinutes: 7 * 1440,
      types: { 34: [70, 350, 28, 84, 21] },
    });
  });

  it('leaves out a type with no fill on one side', () => {
    const rollup = buildHubFillRollup(
      60003760,
      week({ 34: [side(10, 50), side(0, 0, 3)], 35: [side(0, 0), side(4, 12)] })
    );
    expect(rollup?.types).toEqual({});
  });

  it('publishes nothing from fewer than seven usable days', () => {
    const types: HubActivityDay['types'] = { 34: [side(1, 1), side(1, 1)] };
    expect(buildHubFillRollup(60003760, week(types).slice(1))).toBeNull();
  });

  it('skips a barely covered day and reaches further back instead', () => {
    const types: HubActivityDay['types'] = { 34: [side(1, 2), side(1, 1)] };
    const thin = day('2026-12-31', types, MIN_DAY_SPAN_MINUTES - 1);
    const older = Array.from({ length: HUB_FILL_DAYS }, (_, i) => day(`2026-12-${30 - i}`, types));
    const rollup = buildHubFillRollup(60003760, [thin, ...older]);
    expect(rollup).toMatchObject({ from: '2026-12-24', to: '2026-12-30' });
    expect(rollup?.types[34]).toEqual([7, 14, 7, 7, 0]);
  });
});
