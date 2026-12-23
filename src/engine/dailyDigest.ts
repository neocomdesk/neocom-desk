import { minutesOfDayIn } from '@/lib/timestamp';

export const DIGEST_EVENT_IDS = ['industryJobComplete', 'planetaryExtractionDone'] as const;
export type DigestEventId = (typeof DIGEST_EVENT_IDS)[number];

export function isDigestEventId(value: string): value is DigestEventId {
  return (DIGEST_EVENT_IDS as readonly string[]).includes(value);
}

export interface DigestQuietWindow {
  start: string;
  end: string;
  timeZone: string;
}

const QUIET_STEP_MS = 15 * 60 * 1000;
const STEPS_PER_DAY = 96;

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function quietCheck(window: DigestQuietWindow | null): (ms: number) => boolean {
  if (!window) return () => false;
  const start = minutesOf(window.start);
  const end = minutesOf(window.end);
  if (start === end) return () => false;
  const minutesAt = minutesOfDayIn(window.timeZone);
  return (ms) => {
    const now = minutesAt(ms);
    return start < end ? now >= start && now < end : now >= start || now < end;
  };
}

export function nextDigestSlot(
  completedAt: number,
  hour: number,
  quiet: DigestQuietWindow | null
): number {
  const isQuiet = quietCheck(quiet);
  const day = new Date(completedAt);
  let slot = completedAt;
  for (let offset = -1; offset <= 2; offset += 1) {
    slot = new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset, hour).getTime();
    for (let step = 0; step < STEPS_PER_DAY && isQuiet(slot); step += 1) slot += QUIET_STEP_MS;
    if (slot >= completedAt) return slot;
  }
  return slot;
}

export function summarizeDigestKeys(keys: readonly string[]): { jobs: number; planets: number } {
  const jobs = new Set<string>();
  const planets = new Set<string>();
  for (const key of keys) {
    const [characterId, eventId, subject] = key.split(':');
    if (eventId === 'industryJobComplete') jobs.add(`${characterId}:${subject}`);
    if (eventId === 'planetaryExtractionDone') planets.add(`${characterId}:${subject}`);
  }
  return { jobs: jobs.size, planets: planets.size };
}
