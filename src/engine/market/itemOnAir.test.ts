import { describe, expect, it } from 'vitest';
import type { AttributeSection } from './itemAttributeSections';
import type { DisplayAttribute } from './itemAttributes';
import { hullOnAir, itemOnAir } from './itemOnAir';

const row = (attributeId: number, name: string, value: number): DisplayAttribute => ({
  attributeId,
  name,
  unit: null,
  value,
});
const group = (category: string, attributes: DisplayAttribute[]): AttributeSection => ({
  kind: 'group',
  group: { category, attributes },
});
const names = (rows: DisplayAttribute[]) => rows.map((r) => r.name);

describe('hullOnAir', () => {
  it('keeps the slots, mounts and flight figures and drops the rest', () => {
    const facts = hullOnAir([
      group('Fitting', [
        row(14, 'High', 3),
        row(13, 'Medium', 3),
        row(12, 'Low', 4),
        row(48, 'CPU', 130),
        row(1154, 'Rig', 3),
        row(102, 'Turret', 3),
        row(101, 'Launcher', 0),
      ]),
      group('Structure', [row(4, 'Mass', 1_067_000)]),
      group('Speed and Travel', [row(37, 'Velocity', 365)]),
    ]);
    expect(facts.slots).toEqual({ high: 3, medium: 3, low: 4 });
    expect(names(facts.mounts)).toEqual(['Rig', 'Turret']);
    expect(names(facts.flight)).toEqual(['Velocity']);
  });

  it('says subsystems set the slots', () => {
    const facts = hullOnAir([
      group('Fitting', [{ ...row(14, 'High', 0), fromSubsystems: true }, row(1154, 'Rig', 3)]),
    ]);
    expect(facts.slots).toBe('subsystems');
  });
});

describe('itemOnAir', () => {
  it('leads with what the item does, then what it costs to fit', () => {
    const shown = itemOnAir([
      group('Fitting', [row(50, 'CPU usage', 45)]),
      group('Shield', [row(72, 'Shield bonus', 2600)]),
      group('Structure', [row(4, 'Mass', 0)]),
      group('Miscellaneous', [row(633, 'Meta Level', 5), row(983, 'Signature', 25)]),
      group('Drones', [row(283, 'Capacity', 0)]),
    ]);
    expect(
      shown.map((s) => s.kind === 'group' && [s.group.category, ...names(s.group.attributes)])
    ).toEqual([
      ['Shield', 'Shield bonus'],
      ['Miscellaneous', 'Signature'],
      ['Fitting', 'CPU usage'],
    ]);
  });

  it('keeps the fitting cost of an item with more facts than one frame holds', () => {
    const many = Array.from({ length: 33 }, (_, i) => row(2000 + i, `Fact ${i}`, 1));
    const shown = itemOnAir([
      group('Fitting', [row(50, 'CPU usage', 45), row(30, 'Powergrid', 9)]),
      group('Damage', many),
    ]);
    const rows = shown.flatMap((s) => (s.kind === 'group' ? names(s.group.attributes) : []));
    expect(rows.slice(-2)).toEqual(['CPU usage', 'Powergrid']);
    expect(rows).toHaveLength(13);
  });
});
