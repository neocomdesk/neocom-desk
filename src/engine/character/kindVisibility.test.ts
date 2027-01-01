import { describe, expect, it } from 'vitest';
import { CHARACTER_BOARD_ITEM_KINDS, buildCharacterBoard, type BoardClockSource } from './board';
import {
  filterByKinds,
  hiddenKindCount,
  hideKinds,
  kindVisibility,
  parseHiddenKeys,
  shownKinds,
  toggleHiddenKind,
} from './kindVisibility';

const moon = (id: string, hideAs: 'moonChunk' | 'sharedMoonPop'): BoardClockSource => ({
  id,
  subject: id,
  detail: '',
  deadlineMs: 1,
  hideAs,
});

const board = buildCharacterBoard({
  nowMs: 0,
  moonPops: [moon('corp', 'moonChunk'), moon('shared', 'sharedMoonPop')],
});

const shown = (...hidden: Parameters<typeof filterByKinds>[1]) =>
  filterByKinds(board, hidden).map((item) => item.sourceId);

describe('the one Moon pops kind over two saved hide keys', () => {
  it('keeps exactly the moons hidden that a pilot had hidden under one old kind', () => {
    expect(shown()).toEqual(['corp', 'shared']);
    expect(shown('moonChunk')).toEqual(['shared']);
    expect(shown('sharedMoonPop')).toEqual(['corp']);
    expect(shown('moonChunk', 'sharedMoonPop')).toEqual([]);
  });

  it('reads as partly hidden with one key, and one toggle shows it all', () => {
    expect(kindVisibility(['moonChunk'], 'moonPop')).toBe('some');
    expect(toggleHiddenKind(['moonChunk', 'orderExpiry'], 'moonPop')).toEqual(['orderExpiry']);
  });

  it('hides both keys from shown, and counts the kind once', () => {
    const hidden = toggleHiddenKind([], 'moonPop');
    expect(hidden).toEqual(['moonChunk', 'sharedMoonPop']);
    expect(kindVisibility(hidden, 'moonPop')).toBe('all');
    expect(hiddenKindCount(hidden)).toBe(1);
  });

  it('parses only stored keys, never the merged kind id', () => {
    expect(parseHiddenKeys(['moonChunk', 'moonPop', 'nope', 'orderExpiry'])).toEqual([
      'moonChunk',
      'orderExpiry',
    ]);
  });
});

describe('shownKinds', () => {
  it('shows everything when nothing is hidden', () => {
    expect(shownKinds([])).toEqual(new Set(CHARACTER_BOARD_ITEM_KINDS));
  });

  it('shows the complement of what is hidden', () => {
    const shown = shownKinds(['industryJob', 'orderExpiry']);
    expect(shown.has('industryJob')).toBe(false);
    expect(shown.has('orderExpiry')).toBe(false);
    expect(shown.has('calendarEvent')).toBe(true);
    expect(shown.size).toBe(CHARACTER_BOARD_ITEM_KINDS.length - 2);
  });

  it('shows a kind nobody has an opinion about', () => {
    const hidden = ['industryJob'] as const;
    for (const kind of CHARACTER_BOARD_ITEM_KINDS) {
      if (kind !== 'industryJob') expect(shownKinds(hidden).has(kind)).toBe(true);
    }
  });

  it('can show nothing at all', () => {
    expect(shownKinds(hideKinds(CHARACTER_BOARD_ITEM_KINDS)).size).toBe(0);
  });
});

describe('toggleHiddenKind', () => {
  it('hides a kind that was shown', () => {
    expect(toggleHiddenKind([], 'planetExtraction')).toEqual(['planetExtraction']);
  });

  it('shows a kind that was hidden, leaving the others alone', () => {
    expect(toggleHiddenKind(['planetExtraction', 'orderExpiry'], 'planetExtraction')).toEqual([
      'orderExpiry',
    ]);
  });
});
