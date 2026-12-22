import { describe, it, expect } from 'vitest';
import { entriesInDraft } from '@/lib/entriesInDraft';

describe('entriesInDraft', () => {
  const unmatched = [{ name: 'Nope', lines: [2, 4] }];
  const appraised = 'Tritanium 1\r\nNope 2\r\nPyerite 3\r\nNope 4';
  const linesIn = (draft: string) => entriesInDraft(draft, appraised, unmatched);

  it('keeps the numbers whatever the line breaks', () => {
    expect(linesIn(appraised.replaceAll('\r\n', '\n'))).toEqual(unmatched);
  });

  it('drops only the line that was edited', () => {
    expect(linesIn('Tritanium 1\nMexallon 2\nPyerite 3\nNope 4')).toEqual([
      { name: 'Nope', lines: [4] },
    ]);
  });

  it('follows a line that moved', () => {
    expect(linesIn('Tritanium 1\nPyerite 3\nNope 4')).toEqual([{ name: 'Nope', lines: [3] }]);
  });

  it('drops an entry with no lines left', () => {
    expect(linesIn('Tritanium 1')).toEqual([]);
  });

  it('leaves the entries alone when the appraised text is unknown', () => {
    expect(entriesInDraft('Tritanium 1', undefined, unmatched)).toBe(unmatched);
  });
});
