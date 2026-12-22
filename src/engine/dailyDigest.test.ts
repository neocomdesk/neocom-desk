import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nextDigestSlot, summarizeDigestKeys } from './dailyDigest';

const zone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Berlin';
});
afterAll(() => {
  process.env.TZ = zone;
});

const at = (month: number, day: number, hour: number, minute = 0) =>
  new Date(2026, month - 1, day, hour, minute).getTime();
const quiet = (start: string, end: string) => ({ start, end, timeZone: 'Europe/Berlin' });

describe('nextDigestSlot', () => {
  it('picks the next send hour after completion', () => {
    expect(nextDigestSlot(at(6, 1, 7, 30), 8, null)).toBe(at(6, 1, 8));
    expect(nextDigestSlot(at(6, 1, 8), 8, null)).toBe(at(6, 1, 8));
    expect(nextDigestSlot(at(6, 1, 8, 1), 8, null)).toBe(at(6, 2, 8));
  });

  it('defers past Quiet Time and includes completions made meanwhile', () => {
    expect(nextDigestSlot(at(6, 1, 8, 30), 8, quiet('22:00', '09:00'))).toBe(at(6, 1, 9));
  });

  it('rolls over midnight from a late send hour', () => {
    expect(nextDigestSlot(at(6, 2, 2), 23, quiet('22:00', '07:00'))).toBe(at(6, 2, 7));
  });

  it('uses the next valid time on a skipped hour and one time on a repeated hour', () => {
    expect(nextDigestSlot(at(3, 29, 0), 2, null)).toBe(at(3, 29, 3));
    const first = nextDigestSlot(at(10, 25, 0), 2, null);
    expect(nextDigestSlot(first + 1, 2, null)).toBe(at(10, 26, 2));
  });
});

describe('summarizeDigestKeys', () => {
  it('counts distinct jobs and distinct colonies per character', () => {
    expect(
      summarizeDigestKeys([
        '1:industryJobComplete:10',
        '1:industryJobComplete:10',
        '2:industryJobComplete:11',
        '1:planetaryExtractionDone:40:100',
        '1:planetaryExtractionDone:40:200',
        '2:planetaryExtractionDone:40:100',
      ])
    ).toEqual({ jobs: 2, planets: 2 });
  });
});
