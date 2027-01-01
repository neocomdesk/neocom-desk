import { describe, expect, it } from 'vitest';
import { PRICE_WALL_RATIO, sellShortfall } from '@/engine/market/sellShortfall';
import type { HubOrder } from '@/engine/market/haulingMarket';

const HUB = 60003760;
const sell = (price: number, volume_remain: number, location_id = HUB): HubOrder => ({
  price,
  volume_remain,
  location_id,
  is_buy_order: false,
});

describe('sellShortfall', () => {
  it('reports the units listed and their average when the station is short', () => {
    expect(sellShortfall([sell(100, 10), sell(130, 10)], HUB, 25)).toEqual({
      kind: 'short',
      need: 25,
      listed: 20,
      best: 100,
      avg: 115,
    });
  });

  it('reports a price wall when filling averages above the threshold', () => {
    expect(sellShortfall([sell(100, 1), sell(200, 100)], HUB, 4)).toEqual({
      kind: 'wall',
      need: 4,
      listed: 101,
      best: 100,
      avg: 175,
    });
  });

  it('is silent when the average sits at the threshold or below', () => {
    expect(PRICE_WALL_RATIO).toBe(1.1);
    expect(sellShortfall([sell(1000, 1), sell(1200, 1)], HUB, 2)).toBeNull();
    expect(sellShortfall([sell(100, 5)], HUB, 5)).toBeNull();
  });

  it('reports none listed when the station sells none', () => {
    const elsewhere = sell(50, 100, 60008494);
    expect(sellShortfall([elsewhere], HUB, 3)).toEqual({ kind: 'none', need: 3 });
  });

  it('is silent when nothing is needed', () => {
    expect(sellShortfall([], HUB, 0)).toBeNull();
  });
});
