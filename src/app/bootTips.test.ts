import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '@/i18n/locales/en.json';
import { BOOT_TIP_KEYS, getBootTip, nextBootTip, pickBootTip, resetBootTip } from './bootTips';

const lookup = (key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      en
    );

describe('bootTips', () => {
  it('every tip key has copy in en.json, and every en.json tip is listed', () => {
    for (const key of BOOT_TIP_KEYS) {
      expect(typeof lookup(key), key).toBe('string');
    }
    const listed = BOOT_TIP_KEYS.map((key) => key.replace('boot.tips.', '')).sort();
    expect(Object.keys(en.boot.tips).sort()).toEqual(listed);
  });

  it('pickBootTip maps the random range onto the list, including the top edge', () => {
    expect(pickBootTip(() => 0)).toBe(BOOT_TIP_KEYS[0]);
    expect(pickBootTip(() => 0.999999)).toBe(BOOT_TIP_KEYS[BOOT_TIP_KEYS.length - 1]);
    expect(pickBootTip(() => 1)).toBe(BOOT_TIP_KEYS[BOOT_TIP_KEYS.length - 1]);
  });

  it('nextBootTip never returns the current tip', () => {
    for (const current of BOOT_TIP_KEYS) {
      for (const r of [0, 0.3, 0.7, 1]) {
        expect(nextBootTip(current, () => r)).not.toBe(current);
      }
    }
  });

  it('getBootTip is stable until reset', () => {
    resetBootTip();
    const first = getBootTip();
    for (let i = 0; i < 20; i++) expect(getBootTip()).toBe(first);
  });

  describe('by pointer', () => {
    const hidden = ['commandPalette', 'shortcutsList', 'pageKeys', 'pasteFit', 'pasteLocal'].map(
      (name) => `boot.tips.${name}`
    );
    const steps = BOOT_TIP_KEYS.map((_, i) => i / BOOT_TIP_KEYS.length);
    const pointer = (coarse: boolean) =>
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: coarse && query === '(pointer: coarse)',
      }));
    const pool = () => new Set(steps.map((r) => pickBootTip(() => r)));

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      resetBootTip();
    });

    it('never gives a touch device a tip that needs a keyboard', () => {
      pointer(true);
      expect([...pool()]).toEqual(BOOT_TIP_KEYS.filter((key) => !hidden.includes(key)));
      for (const current of BOOT_TIP_KEYS) {
        for (const r of [...steps, 1]) {
          const next = nextBootTip(current, () => r);
          expect(hidden).not.toContain(next);
          expect(next).not.toBe(current);
        }
      }
    });

    it('filters the cached tip too, and reads the pointer again after a reset', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      pointer(true);
      resetBootTip();
      expect(getBootTip()).toBe('boot.tips.pasteBack');
      pointer(false);
      expect(getBootTip()).toBe('boot.tips.pasteBack');
      resetBootTip();
      expect(getBootTip()).toBe('boot.tips.commandPalette');
    });

    it('keeps every tip with a fine pointer or without matchMedia', () => {
      pointer(false);
      expect(pool().size).toBe(BOOT_TIP_KEYS.length);
      vi.stubGlobal('matchMedia', undefined);
      expect(pool().size).toBe(BOOT_TIP_KEYS.length);
    });
  });
});
