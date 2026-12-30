// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  bearingFrom,
  bearingOf,
  BEARINGS,
  dirtWord,
  readShipLook,
  saveShipLook,
  UNCHANGED_LOOK,
} from './shipLook';

afterEach(() => localStorage.clear());

describe('ship look storage', () => {
  it('keeps the sun and dirt per hull', () => {
    const look = { sun: { direction: 90, height: 10 }, dirt: -1.5 };
    saveShipLook(587, look);
    expect(readShipLook(587)).toEqual(look);
    expect(readShipLook(588)).toEqual(UNCHANGED_LOOK);
  });

  it('stores nothing for a look that was reset', () => {
    saveShipLook(587, { sun: null, dirt: 0.5 });
    saveShipLook(587, UNCHANGED_LOOK);
    expect(localStorage).toHaveLength(0);
  });

  it('drops what it cannot read', () => {
    for (const saved of ['nonsense', 'null', '[]', '{"sun":{"direction":"up"},"dirt":"x"}']) {
      localStorage.setItem('shipLook.587', saved);
      expect(readShipLook(587)).toEqual(UNCHANGED_LOOK);
    }
  });
});

describe('sun bearing', () => {
  it('puts ahead of the bow in the middle of the track, port below and starboard above', () => {
    expect([0, 90, 180, 320.2].map(bearingOf)).toEqual([0, 90, 180, -40]);
  });

  it('turns a place on the track back into a direction', () => {
    expect([-90, -40, 0, 180].map(bearingFrom)).toEqual([270, 320, 0, 180]);
  });

  it('leaves the handle where it was put, at both ends of the track too', () => {
    for (const bearing of [BEARINGS.min, -90, 0, 90, BEARINGS.max])
      expect(bearingOf(bearingFrom(bearing))).toBe(bearing);
  });
});

describe('dirtWord', () => {
  it('compares a level with the usual one', () => {
    expect([-2, -0.1, 0, 0.1].map((level) => dirtWord(level, 0))).toEqual([
      'cleaner',
      'cleaner',
      'usual',
      'dirtier',
    ]);
  });
});
