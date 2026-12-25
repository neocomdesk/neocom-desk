import { describe, expect, it } from 'vitest';
import {
  labelsIn,
  parseViewerAnswers,
  toGuideEntries,
  viewerAnswerProblems,
} from './viewerAnswers.mjs';

const DOC = `# Fittings

## Purpose

### Not a question

## What viewers ask

### How do I improve a fit?

Open the fit and press **Improve**.
Pick a goal.

- Why: It shows what you
  give up.
- Page: \`/ships/fittings\`
- Login: not needed
- Also asked as: better fit, more dps
- Answer id: \`fit-improve\`

## Gaps

### Also not a question
`;

const labels = labelsIn({ fittings: { improve: 'Improve' } });
const parsed = parseViewerAnswers(DOC, 'fittings.md');
const problemsWith = (change) => viewerAnswerProblems([{ ...parsed[0], ...change }], labels);

describe('viewer answers', () => {
  it('reads only the viewer section, joining wrapped lines', () => {
    expect(parsed).toEqual([
      {
        id: 'fit-improve',
        file: 'fittings.md',
        unknown: [],
        question: 'How do I improve a fit?',
        answer: 'Open the fit and press **Improve**. Pick a goal.',
        why: 'It shows what you give up.',
        page: '/ships/fittings',
        login: 'not needed',
        ask: ['better fit', 'more dps'],
      },
    ]);
    expect(parseViewerAnswers('# Mail\n', 'mail.md')).toEqual([]);
  });

  it('keeps a line that is not a known field, so the check can report it', () => {
    const [answer] = parseViewerAnswers(DOC.replace('- Why:', '- Whys:'), 'fittings.md');
    expect(answer.unknown).toEqual(['Whys: It shows what you give up.']);
  });

  it('exports plain text with a full link', () => {
    expect(toGuideEntries(parsed)).toEqual([
      {
        id: 'fit-improve',
        question: 'How do I improve a fit?',
        answer: 'Open the fit and press Improve. Pick a goal.',
        url: 'https://neocomdesk.com/ships/fittings',
        opens_logged_out: true,
        ask: ['better fit', 'more dps'],
        why: 'It shows what you give up.',
      },
    ]);
  });

  it('accepts a complete answer', () => {
    expect(viewerAnswerProblems(parsed, labels)).toEqual([]);
  });

  it.each([
    [{ id: undefined }, 'no Answer id'],
    [{ answer: '' }, 'no answer'],
    [{ page: 'ships' }, 'starts with /'],
    [{ login: 'maybe' }, 'needed or not needed'],
    [{ ask: [] }, 'Also asked as'],
    [{ unknown: ['Whys: typo'] }, 'not a known field: Whys: typo'],
    [{ answer: 'word '.repeat(63).trim() }, '63 words'],
    [{ answer: 'Press **Upgrade**.' }, '**Upgrade**, which is not text in the app'],
  ])('reports %j', (change, message) => {
    expect(problemsWith(change)).toEqual([expect.stringContaining(message)]);
  });

  it('reports a repeated answer id', () => {
    expect(viewerAnswerProblems([...parsed, ...parsed], labels)).toEqual([
      expect.stringContaining('repeats the answer id fit-improve'),
    ]);
  });
});
