import { describe, it, expect } from 'vitest';
import en from '@/i18n/locales/en.json';
import { ROUTE_REQUIREMENTS, type AppRoutePath } from './routeScopes';
import { isVisitorPath } from './visitorMode';
import { visitorPitchKey } from './visitorPitch';

const locked = (Object.keys(ROUTE_REQUIREMENTS) as AppRoutePath[]).filter(
  (path) => !isVisitorPath(path)
);

describe('visitorPitchKey', () => {
  it('gives every locked page its own sentence', () => {
    const pitches: Record<string, string> = en.visitor.pitch;
    const without = locked.filter(
      (path) => !pitches[visitorPitchKey(path).replace('visitor.pitch.', '')]
    );
    expect(without).toEqual([]);
  });

  it('gives a sub-page the sentence of its family', () => {
    expect(visitorPitchKey('/fleets/stats')).toBe(visitorPitchKey('/fleets'));
    expect(visitorPitchKey('/corp/assets/*')).toBe(visitorPitchKey('/corp'));
  });

  it('falls back to the generic line for a page with no family', () => {
    expect(visitorPitchKey('/market')).toBe('visitor.pageNeedsLogin');
  });
});
