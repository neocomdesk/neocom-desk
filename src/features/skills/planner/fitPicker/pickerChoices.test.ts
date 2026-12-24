import { describe, it, expect } from 'vitest';
import type { Fitting } from '@/engine/fittings/types';
import { searchFits, type PickerFit } from './pickerChoices';

const fitting: Fitting = {
  name: 'Ratter',
  shipTypeId: 1,
  modules: [{ typeId: 2, slot: { kind: 'high', index: 0 }, state: 'active' }],
  drones: [],
} as unknown as Fitting;

const fits: PickerFit[] = [
  { key: 'a', source: 'saved', name: 'Ratter', hull: 'Vexor', fitting },
  { key: 'b', source: 'corp', name: 'Fleet Ferox', hull: 'Ferox', fitting },
];
const typeName = (id: number) => (id === 2 ? 'Neutron Blaster II' : 'Hull');
const keys = (query: string, source: PickerFit['source'] | null = null) =>
  searchFits(fits, query, source, typeName).map((r) => [r.fit.key, r.moduleHit]);

describe('searchFits', () => {
  it('matches a fit by its name or hull', () => {
    expect(keys('vexor')).toEqual([['a', undefined]]);
  });

  it('matches a fit by a module it carries, and names the module', () => {
    expect(keys('blaster', 'corp')).toEqual([['b', 'Neutron Blaster II']]);
  });

  it('keeps every fit of the chosen source with no query', () => {
    expect(keys('', 'saved')).toEqual([['a', undefined]]);
  });
});
