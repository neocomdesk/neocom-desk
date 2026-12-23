import { describe, it, expect } from 'vitest';
import { defaultHighsecOnly, needsSkyhookNote } from './findBestView';

describe('finder defaults', () => {
  it('Highsec only starts on for a highsec home only', () => {
    expect(defaultHighsecOnly(0.9)).toBe(true);
    expect(defaultHighsecOnly(0.5)).toBe(true);
    expect(defaultHighsecOnly(0.4)).toBe(false);
    expect(defaultHighsecOnly(-0.6)).toBe(false);
    expect(defaultHighsecOnly(null)).toBe(false);
  });

  it('the nullsec note shows for nullsec only', () => {
    expect(needsSkyhookNote(-0.3)).toBe(true);
    expect(needsSkyhookNote(0.0)).toBe(true);
    expect(needsSkyhookNote(0.3)).toBe(false);
    expect(needsSkyhookNote(0.8)).toBe(false);
    expect(needsSkyhookNote(null)).toBe(false);
  });
});
