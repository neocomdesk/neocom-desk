import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { SIGHTING_COLORS } from '@/engine/starMap/layerScales';
import type { MapSystem } from '@/engine/starMap/model';
import { HOUR_MS } from '@/lib/age';
import { FAINT_DOT } from './plain';

const NOW = Date.UTC(2026, 11, 24, 1);
const system = {} as MapSystem;

const registry = async () => {
  vi.resetModules();
  return import('./registry');
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Winter Nexus layer', () => {
  it('is offered while the event runs and gone once it ends', async () => {
    expect((await registry()).LAYER_IDS).toContain('winterNexus');
    vi.setSystemTime(Date.UTC(2027, 0, 7, 11));
    const after = await registry();
    expect(after.LAYER_IDS).not.toContain('winterNexus');
    expect(after.layerById('winterNexus').id).toBe(after.DEFAULT_LAYER_ID);
  });

  it('shows no sighting, and asks zKillboard nothing, in a page left open past the end', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { default: layer } = await import('./winterNexusLayer');
    vi.setSystemTime(Date.UTC(2027, 0, 7, 11));
    expect((await layer.load()).values.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('says how many ships were lost and how long ago, coloured by age', async () => {
    const { default: layer } = await import('./winterNexusLayer');
    const value = { losses: 2, lastAt: NOW - HOUR_MS };
    expect(layer.dot(system, value).fill).toBe(SIGHTING_COLORS.fresh);
    expect(layer.figure?.(system, value)).toEqual({
      text: `2 losses · ${i18n.t('common.age.hours', { count: 1 })}`,
      color: SIGHTING_COLORS.fresh,
    });
    expect(layer.badge?.(system, value)?.text).toBe('2');
  });

  it('leaves a system with no loss faint and unlabelled', async () => {
    const { default: layer } = await import('./winterNexusLayer');
    expect(layer.dot(system, undefined).fill).toBe(FAINT_DOT);
    expect(layer.figure?.(system, undefined)).toBeNull();
    expect(layer.badge?.(system, undefined)).toBeNull();
  });
});
