import { afterEach, describe, it, expect } from 'vitest';
import i18n from '@/i18n';
import {
  atDate,
  clockAt,
  dateTimeAt,
  dateWithYear,
  dayWithYear,
  monthLabel,
  shortDate,
  shortDateTime,
  signedIsk,
} from './moonsFormat';

describe('dateWithYear', () => {
  const now = new Date('2026-10-26T12:00:00Z');
  it('adds the year only when it is not the current one', () => {
    expect(dateWithYear('2026-10-18', now)).toBe('18 Oct');
    expect(dateWithYear('2025-12-30T10:00:00Z', now)).toBe('30 Dec 2025');
  });
  it('marks an instant shown in EVE time as UTC', () => {
    expect(dateTimeAt('2026-10-18T14:00:00Z', 'UTC', now)).toBe('18 Oct 14:00\u00a0UTC');
  });
});

function inHostZone(zone: string, fn: () => void) {
  const was = process.env.TZ;
  process.env.TZ = zone;
  try {
    fn();
  } finally {
    process.env.TZ = was;
  }
}

describe('instants follow the Time format clock', () => {
  const now = new Date('2026-10-26T12:00:00Z');
  const late = '2026-10-18T23:30:00Z';

  it('reads EVE time when the setting is EVE time', () => {
    inHostZone('Pacific/Auckland', () => {
      expect(atDate(late, 'UTC')).toBe('18 Oct');
      expect(shortDateTime(late, 'UTC')).toBe('18 Oct 23:30');
      expect(clockAt(Date.parse(late), 'UTC')).toBe('23:30\u00a0UTC');
    });
  });

  it("reads the viewer's own clock, unmarked, when the setting is local", () => {
    inHostZone('Pacific/Auckland', () => {
      expect(atDate(late, undefined)).toBe('19 Oct');
      expect(shortDateTime(late, undefined)).toBe('19 Oct 12:30');
      expect(dateTimeAt(late, undefined, now)).toBe('19 Oct 12:30');
      expect(clockAt(Date.parse(late), undefined)).toBe('12:30');
    });
  });

  it('leaves a ledger day an EVE day whatever the clock', () => {
    inHostZone('Pacific/Auckland', () => expect(shortDate('2026-10-18')).toBe('18 Oct'));
  });
});

describe('dates speak the app language', () => {
  const now = new Date('2026-10-26T12:00:00Z');
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it.each([
    ['en', '18 Oct', '18 Oct 2025', 'Oct 2026', '18 Oct 14:00\u00a0UTC'],
    ['de', '18. Okt', '18. Okt. 2025', 'Okt. 2026', '18. Okt 14:00\u00a0UTC'],
    ['ja', '10月18日', '2025年10月18日', '2026年10月', '10月18日 14:00\u00a0UTC'],
    ['ru', '18 окт', '18 окт. 2025', 'окт. 2026 г.', '18 окт 14:00\u00a0UTC'],
  ])('in %s', async (language, day, withYear, month, instant) => {
    await i18n.changeLanguage(language);
    expect(shortDate('2026-10-18')).toBe(day);
    expect(dayWithYear('2025-10-18')).toBe(withYear);
    expect(dateWithYear('2025-10-18', now)).toBe(withYear);
    expect(monthLabel('2026-10')).toBe(month);
    expect(dateTimeAt('2026-10-18T14:00:00Z', 'UTC', now)).toBe(instant);
  });

  it('keeps a ledger day an EVE day in every host zone', async () => {
    await i18n.changeLanguage('de');
    for (const zone of ['Pacific/Auckland', 'America/Los_Angeles'])
      inHostZone(zone, () => expect(shortDate('2026-10-18')).toBe('18. Okt'));
  });

  it.each(['de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'])(
    'never ends a date in a full stop that would double at the end of a sentence in %s',
    async (language) => {
      await i18n.changeLanguage(language);
      for (let month = 1; month <= 12; month += 1) {
        const day = `2025-${String(month).padStart(2, '0')}-18`;
        expect(shortDate(day)).not.toMatch(/\.$/);
        expect(dayWithYear(day)).not.toMatch(/\.$/);
      }
    }
  );
});

describe('signedIsk', () => {
  it('shows the direction with a real minus sign', () => {
    expect(signedIsk(-1_800_000)).toBe('\u22121,800,000');
    expect(signedIsk(4_200_000)).toBe('+4,200,000');
  });
});
