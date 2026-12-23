import { describe, expect, it } from 'vitest';
import {
  dateColumnWidthClass,
  MAX_ORE_ICONS,
  oreColumnWidthClass,
  systemColumnWidthClass,
} from './taxColumnWidths';

describe('oreColumnWidthClass', () => {
  it('fits the most ore icons any row shows, floored at the header', () => {
    expect(oreColumnWidthClass([])).toBe('sm:w-14');
    expect(oreColumnWidthClass([1, 1])).toBe('sm:w-14');
    expect(oreColumnWidthClass([1, 3])).toBe('sm:w-20');
    expect(oreColumnWidthClass([4])).toBe('sm:w-24');
  });

  it('is widest once a row shows the most icons a cell holds', () => {
    expect(oreColumnWidthClass([MAX_ORE_ICONS])).toBe('sm:w-28');
    expect(oreColumnWidthClass([MAX_ORE_ICONS + 3])).toBe('sm:w-28');
  });
});

describe('dateColumnWidthClass', () => {
  it('fits one date and the header, or widens for a combined date range', () => {
    expect(dateColumnWidthClass(false)).toBe('sm:w-28');
    expect(dateColumnWidthClass(true)).toBe('sm:w-36');
  });
});

describe('systemColumnWidthClass', () => {
  it('fits a short name and its security, floored at the header', () => {
    expect(systemColumnWidthClass([])).toBe('sm:w-24');
    expect(systemColumnWidthClass(['Jita'])).toBe('sm:w-24');
  });

  it('fits a nullsec or wormhole code', () => {
    expect(systemColumnWidthClass(['1DQ1-A'])).toBe('sm:w-28');
    expect(systemColumnWidthClass(['J105443'])).toBe('sm:w-28');
  });

  it('grows with the longest name on screen', () => {
    expect(systemColumnWidthClass(['Jita', 'Kusomonmon'])).toBe('sm:w-32');
    expect(systemColumnWidthClass(['Nourvukaiken', 'Jita'])).toBe('sm:w-36');
    expect(systemColumnWidthClass(['Ardishapur Prime'])).toBe('sm:w-40');
    expect(systemColumnWidthClass(['Tash-Murkon Prime'])).toBe('sm:w-44');
  });

  it('stops at 8rem in a tight table, so Payee keeps its room', () => {
    expect(systemColumnWidthClass(['Jita'], true)).toBe('sm:w-24');
    expect(systemColumnWidthClass(['J105443'], true)).toBe('sm:w-28');
    expect(systemColumnWidthClass(['Nourvukaiken'], true)).toBe('sm:w-32');
    expect(systemColumnWidthClass(['Tash-Murkon Prime'], true)).toBe('sm:w-32');
  });

  it('stops growing past the longest system name in the game', () => {
    expect(systemColumnWidthClass(['Sanctified Vidette'])).toBe('sm:w-44');
    expect(systemColumnWidthClass(['A name longer than any system'])).toBe('sm:w-44');
  });
});
