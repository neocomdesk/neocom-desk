import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { STORM_COLORS, UNKNOWN_STORM_COLOR } from '@/engine/starMap/layerScales';
import type { StormKind, SystemStorm } from '@/engine/starMap/metaliminalStorms';
import type { MapSystem } from '@/engine/starMap/model';
import layer from './metaliminalStormsLayer';
import { FAINT_DOT } from './plain';

const system = (id: number) => ({ id }) as MapSystem;

function hit(kind: StormKind | null, jumps: number, name = 'Storm'): SystemStorm {
  return {
    storm: { id: name, kind, name, systemId: 1, systemName: 'A', reportedAt: null },
    jumps,
    strength: jumps <= 1 ? 'strong' : 'weak',
  };
}

const data = (values: [number, SystemStorm[]][]) => ({
  values: new Map(values),
  fetchedAt: new Date(0),
  status: 'ready' as const,
});

describe('Metaliminal storms layer', () => {
  it('fills a strong system and rings a weak one, in the type colour', () => {
    expect(layer.dot(system(1), [hit('gamma', 1)])).toMatchObject({
      fill: STORM_COLORS.gamma,
      glow: true,
    });
    const weak = layer.dot(system(1), [hit('gamma', 2)]);
    expect(weak).toMatchObject({ fill: null, ring: STORM_COLORS.gamma });
    expect(layer.dot(system(1), undefined).fill).toBe(FAINT_DOT);
  });

  it('says no cloaking for Electric, strong and weak alike', () => {
    expect(layer.figure?.(system(1), [hit('electric', 0)])?.text).toBe(
      'Electric strong · no cloaking'
    );
    expect(layer.figure?.(system(1), [hit('electric', 3)])?.text).toBe(
      'Electric weak · no cloaking'
    );
    expect(layer.figure?.(system(1), [hit('plasma', 3)])?.text).toBe('Plasma weak');
  });

  it('names both storms and takes the colour of the first, the stronger', () => {
    const both = [hit('exotic', 1), hit('electric', 3)];
    expect(layer.figure?.(system(1), both)).toEqual({
      text: 'Exotic strong and Electric weak · no cloaking',
      color: STORM_COLORS.exotic,
    });
  });

  it("draws an unknown type under EVE-Scout's own name, and lists it in the legend", () => {
    const value = [hit(null, 0, 'Void Storm')];
    expect(layer.dot(system(1), value).fill).toBe(UNKNOWN_STORM_COLOR);
    expect(layer.figure?.(system(1), value)?.text).toBe('Void Storm strong');
    expect(layer.legend(data([[1, value]]), i18n.t).map((e) => e.label)).toContain('Void Storm');
  });

  it('names the storm centres at every zoom', () => {
    const systems = [system(1), system(2)];
    const values = data([
      [1, [hit('gamma', 0)]],
      [2, [hit('gamma', 1)]],
    ]);
    expect(layer.nameIds?.(values, systems)).toEqual([1]);
  });
});
