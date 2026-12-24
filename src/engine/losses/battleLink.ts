import { isId } from '@/engine/guards';
import { MAX_SIDES } from './battle';

const WHEN = /^(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})$/;
const SIDES = /^\d+(?:\.\d+)*(?:_\d+(?:\.\d+)*)*$/;
const KILL_LINK = /(?:\/kill\/|\/killmails\/|killmail-)(\d+)(?:[/-]([0-9a-f]{40}))?/i;

function battleWhen(time: number): string {
  const iso = new Date(time).toISOString();
  return `${iso.slice(0, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}`;
}

function parseBattleWhen(when: string): number | null {
  const match = WHEN.exec(when);
  if (!match) return null;
  const time = Date.parse(`${match[1]}T${match[2]}:${match[3]}:00Z`);
  return Number.isFinite(time) && battleWhen(time) === when ? time : null;
}

export function battleSlug(systemName: string, time: number): string {
  return `${encodeURIComponent(systemName.replaceAll(' ', '_'))}/${battleWhen(time)}`;
}

export function parseBattlePath(path: string): { systemName: string; at: number } | null {
  const [slug = '', when = '', ...rest] = path.split('/').filter((part) => part !== '');
  const at = parseBattleWhen(when);
  if (slug === '' || at === null || rest.length > 0) return null;
  try {
    return { systemName: decodeURIComponent(slug).replaceAll('_', ' '), at };
  } catch {
    return null;
  }
}

export function formatBattleSides(sides: readonly (readonly number[])[]): string {
  return sides
    .filter((ids) => ids.length > 0)
    .map((ids) => ids.join('.'))
    .join('_');
}

export function parseBattleSides(raw: string | null): number[][] | null {
  if (raw === null || !SIDES.test(raw)) return null;
  const sides = raw.split('_').map((ids) => ids.split('.').map(Number));
  const ids = sides.flat();
  const named = new Set(ids).size === ids.length;
  return named && sides.length <= MAX_SIDES && ids.every(isId) ? sides : null;
}

export function parseKillLink(text: string): { killmailId: number; hash?: string } | null {
  const match = KILL_LINK.exec(text.trim());
  const killmailId = Number(match?.[1]);
  if (!match || !isId(killmailId)) return null;
  return match[2] === undefined ? { killmailId } : { killmailId, hash: match[2] };
}
