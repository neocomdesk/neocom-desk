import { classifyLoadInput } from '@/engine/fittings/linkLoader';
import { isId } from '@/engine/guards';
import { utcDay } from '@/engine/localDay';
import { HOUR_MS } from '@/lib/age';
import { MAX_SIDES } from './battle';

const WHEN = /^(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})$/;
const SIDES = /^\d+(?:\.\d+)*(?:_\d+(?:\.\d+)*)*$/;
const RELATED_LINK = /zkillboard\.com\/related\/(\d+)\/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})\b/i;
const OWN_KILL_LINK = /info=killmail-(\d+)(?:-([0-9a-f]{40}))?/i;

function battleWhen(time: number): string {
  const clock = new Date(time).toISOString().slice(11, 16).replace(':', '');
  return `${utcDay(time)}-${clock}`;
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
  const link = classifyLoadInput(text);
  const own = OWN_KILL_LINK.exec(text);
  const kill =
    link.kind === 'killmail' ? link : own && { killmailId: Number(own[1]), hash: own[2] };
  if (!kill || !isId(kill.killmailId)) return null;
  const { killmailId, hash } = kill;
  return hash === undefined ? { killmailId } : { killmailId, hash };
}

export function parseRelatedLink(text: string): { systemId: number; hour: number } | null {
  const match = RELATED_LINK.exec(text);
  if (!match) return null;
  const [, system, year, month, day, hour, minute] = match;
  const time = parseBattleWhen(`${year}-${month}-${day}-${hour}${minute}`);
  const systemId = Number(system);
  return time === null || !isId(systemId) ? null : { systemId, hour: time - (time % HOUR_MS) };
}

export function isZkillboardFightLink(input: string): boolean {
  const text = input.trim();
  return (
    /^(?:https?:\/\/)?(?:www\.)?zkillboard\.com\/\S+$/i.test(text) &&
    (parseRelatedLink(text) ?? parseKillLink(text)) !== null
  );
}
