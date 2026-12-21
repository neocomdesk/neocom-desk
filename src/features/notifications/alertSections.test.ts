import { describe, expect, it } from 'vitest';
import { groupAlertsByType } from './alertGroups';
import { doneByDay, firesByCharacter, sectionGroups } from './alertSections';

const row = (id: string, eventId: string, firedAt: number, characterId = 1) => ({
  id,
  eventId,
  firedAt,
  characterId,
  title: id,
  body: id,
});

describe('sectionGroups', () => {
  it('orders sections by severity and each section by newest fire', () => {
    const sections = sectionGroups(
      groupAlertsByType([
        row('job', 'industryJobComplete', 90),
        row('idle', 'characterNotTraining', 50),
        row('pi', 'planetaryExtractorExpiring', 70),
        row('fill', 'marketOrderFilled', 95),
      ])
    );
    expect(sections.map((s) => s.id)).toEqual(['needsYou', 'info']);
    expect(sections[0].groups.map((g) => g.key)).toEqual([
      'event:planetaryExtractorExpiring',
      'event:characterNotTraining',
    ]);
    expect(sections[1].groups.map((g) => g.key)).toEqual([
      'event:marketOrderFilled',
      'event:industryJobComplete',
    ]);
  });
});

describe('firesByCharacter', () => {
  it('splits newest-first fires by character, ordered by each one’s newest', () => {
    const split = firesByCharacter([row('a', 'x', 9, 2), row('b', 'x', 8, 1), row('c', 'x', 7, 2)]);
    expect(split.map((s) => [s.characterId, s.entries.length])).toEqual([
      [2, 2],
      [1, 1],
    ]);
  });
});

describe('doneByDay', () => {
  it('buckets by the local day each alert was marked done', () => {
    const now = new Date(2026, 2, 10, 12).getTime();
    const done = (id: string, day: number) => ({
      ...row(id, 'x', 1),
      dismissedAt: new Date(2026, 2, day, 8).getTime(),
    });
    const days = doneByDay([done('a', 10), done('b', 10), done('c', 9), done('d', 2)], now);
    expect(days.map((d) => [d.day, d.entries.length])).toEqual([
      ['today', 2],
      ['yesterday', 1],
      ['earlier', 1],
    ]);
  });
});
