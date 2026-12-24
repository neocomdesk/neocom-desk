import { describe, expect, it } from 'vitest';
import {
  battleSlug,
  formatBattleSides,
  parseBattleSides,
  parseBattlePath,
  parseKillLink,
  parseRelatedLink,
} from './battleLink';

const AT = Date.UTC(2026, 11, 22, 21, 4, 37);

describe('the battle link', () => {
  it('names the system and the EVE minute', () => {
    expect(battleSlug('Tama', AT)).toBe('Tama/2026-12-22-2104');
    expect(battleSlug('Old Man Star', AT)).toBe('Old_Man_Star/2026-12-22-2104');
  });

  it('reads the system and minute back, and refuses anything else', () => {
    const at = Date.UTC(2026, 11, 22, 21, 4);
    expect(parseBattlePath('/Tama/2026-12-22-2104')).toEqual({ systemName: 'Tama', at });
    expect(parseBattlePath('Old_Man_Star/2026-12-22-2104/')).toEqual({
      systemName: 'Old Man Star',
      at,
    });
    for (const bad of [
      '',
      'Tama',
      'Tama/yesterday',
      'Tama/2026-02-30-2104',
      'Tama/2026-12-22-2504',
      'Tama/2026-12-22-2104/more',
      '%E0%A4%A/2026-12-22-2104',
    ]) {
      expect(parseBattlePath(bad)).toBeNull();
    }
  });

  it('carries edited sides both ways', () => {
    const sides = [[99000001, 99000002], [98000003]];
    expect(formatBattleSides(sides)).toBe('99000001.99000002_98000003');
    expect(parseBattleSides('99000001.99000002_98000003')).toEqual(sides);
    expect(formatBattleSides([[1], [], [2]])).toBe('1_2');
  });

  it('ignores sides that are malformed, repeated or more than three', () => {
    for (const bad of [null, '', '1..2', '1_', 'a.b', '1_2_3_4', '1_1', '0']) {
      expect(parseBattleSides(bad)).toBeNull();
    }
  });
});

describe('parseKillLink', () => {
  const hash = 'a'.repeat(40);
  it('reads zKillboard, ESI and Neocom Desk kill links', () => {
    expect(parseKillLink('https://zkillboard.com/kill/123/')).toEqual({ killmailId: 123 });
    expect(parseKillLink(`https://esi.evetech.net/latest/killmails/123/${hash}/`)).toEqual({
      killmailId: 123,
      hash,
    });
    expect(parseKillLink(`https://neocomdesk.com/?info=killmail-123-${hash}`)).toEqual({
      killmailId: 123,
      hash,
    });
  });

  it('is null for text that is no kill link', () => {
    expect(parseKillLink('Tama')).toBeNull();
    expect(parseKillLink('')).toBeNull();
  });
});

describe('parseRelatedLink', () => {
  it('reads the system and hour of a zKillboard related kills link', () => {
    const related = { systemId: 30001363, hour: Date.UTC(2026, 11, 24, 16) };
    expect(parseRelatedLink('https://zkillboard.com/related/30001363/202612241600/')).toEqual(
      related
    );
    expect(parseRelatedLink(' zkillboard.com/related/30001363/202612241600')).toEqual(related);
  });

  it('is null for other links and impossible times', () => {
    for (const bad of [
      'https://zkillboard.com/kill/123/',
      'https://zkillboard.com/related/30001363/',
      'https://zkillboard.com/related/30001363/202613241600/',
      'https://zkillboard.com/related/0/202612241600/',
    ]) {
      expect(parseRelatedLink(bad)).toBeNull();
    }
  });
});
