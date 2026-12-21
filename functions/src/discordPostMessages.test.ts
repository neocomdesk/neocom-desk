import { describe, expect, it } from 'vitest';
import { fleetOpMessage, popMessage } from './discordPostMessages.js';

const URL = 'https://neocomdesk.com';
const READY = Date.parse('2026-12-21T10:00:00Z');
const DECAY = Date.parse('2026-12-21T13:00:00Z');

describe('popMessage', () => {
  it('names the moon with Discord timestamps and a schedule link', () => {
    const text = popMessage({ moon: 'Efa IV - Moon 2', autoFractureAt: DECAY, ore: null }, URL);
    expect(text).toContain('Efa IV - Moon 2');
    expect(text).toContain(`<t:${DECAY / 1000}:R>`);
    expect(text).toContain(`${URL}/corp/moons`);
    expect(text).not.toContain('Ore:');
  });

  it('lists ore names only when given, and never shows ISK', () => {
    const text = popMessage(
      { moon: 'M', autoFractureAt: DECAY, ore: ['Bitumens', 'Coesite'] },
      URL
    );
    expect(text).toContain('Ore: Bitumens, Coesite');
    expect(text).not.toMatch(/ISK/i);
  });

  it('defuses mentions and markdown in names', () => {
    const text = popMessage({ moon: '@everyone **x**', autoFractureAt: DECAY, ore: null }, URL);
    expect(text).not.toContain('@');
    expect(text).not.toContain('**');
  });
});

describe('fleetOpMessage', () => {
  it('shows the op, start, form-up and link', () => {
    const text = fleetOpMessage(
      { opId: 'abc', name: 'Roam', type: 'combat', startsAt: READY, formUp: 'Efa' },
      URL
    );
    expect(text).toContain('**Roam** · combat');
    expect(text).toContain(`<t:${READY / 1000}:F>`);
    expect(text).toContain('Form up: Efa');
    expect(text).toContain(`${URL}/fleets/abc`);
  });

  it('defuses mentions in the name and form-up', () => {
    const text = fleetOpMessage(
      { opId: 'a', name: '@everyone', type: 'other', startsAt: READY, formUp: '@here' },
      URL
    );
    expect(text).not.toContain('@');
  });
});
