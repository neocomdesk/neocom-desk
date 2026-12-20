import { isFiniteNumber, isPlainRecord } from './guards.js';
import { utcDay } from './timeConstants.js';
import type { EsiNotification } from './eveNotificationSelection.js';

export const NO_MENTIONS = { parse: [] as string[] };
export const CORP_APPLICATION_TYPE = 'CorpAppNewMsg';
export const KILL_FEED_PER_RUN = 5;
const NAME_MAX = 60;

const num = (v: unknown): number | null => (isFiniteNumber(v) && v > 0 ? v : null);

export interface DiscordPostBody {
  content: string;
  allowed_mentions: { parse: string[] };
}

export const postBody = (content: string): DiscordPostBody => ({
  content: content.slice(0, 1900),
  allowed_mentions: NO_MENTIONS,
});

export function cleanName(raw: string): string {
  return raw
    .replace(/[\\*_~`|>@#<[\]()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX);
}

export function formatIsk(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'unpriced';
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B ISK`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M ISK`;
  if (abs >= 1e3) return `${Math.round(value / 1e3)}K ISK`;
  return `${Math.round(value)} ISK`;
}

export const applicationKey = (corporationId: number, applicantId: number, atMs: number): string =>
  `app-${corporationId}-${applicantId}-${utcDay(atMs)}`;
export const claimKey = (killmailId: number): string => `claim-${killmailId}`;
export const killKey = (killmailId: number): string => `kill-${killmailId}`;

export function applicantMessage(name: string, appUrl: string): string {
  return `New applicant ${cleanName(name) || 'unknown'}. Review vetting in Neocom Desk: ${appUrl}/corp/vetting`;
}

export interface ClaimSummary {
  pilot: string;
  ship: string;
  amount: number | null;
}

export function claimMessage(claim: ClaimSummary, killmailId: number, appUrl: string): string {
  return `New SRP claim: ${cleanName(claim.pilot) || 'a pilot'} lost ${cleanName(claim.ship)} (${formatIsk(claim.amount)}). Review: ${appUrl}/corp/srp?claim=${killmailId}`;
}

export interface KillSummary {
  killmailId: number;
  side: 'kill' | 'loss';
  pilot: string;
  ship: string;
  system: string;
  value: number | null;
}

export function killMessage(kill: KillSummary, appUrl: string): string {
  const pilot = cleanName(kill.pilot) || 'Unknown';
  const where = cleanName(kill.system);
  const zkb = `https://zkillboard.com/kill/${kill.killmailId}/`;
  if (kill.side === 'loss') {
    return `Loss: ${pilot} lost ${cleanName(kill.ship)} in ${where} (${formatIsk(kill.value)}). ${zkb} File SRP: ${appUrl}/corp/srp`;
  }
  return `Kill: ${pilot} lost ${cleanName(kill.ship)} in ${where} (${formatIsk(kill.value)}). ${zkb}`;
}

export interface CorpApplication {
  corporationId: number;
  applicantId: number;
  atMs: number;
}

function yamlNumber(text: string, key: string): number | null {
  const match = new RegExp(`^${key}:\\s*(\\d+)\\s*$`, 'm').exec(text);
  return match ? Number(match[1]) : null;
}

export function parseCorpApplication(n: EsiNotification): CorpApplication | null {
  if (n.type !== CORP_APPLICATION_TYPE || typeof n.text !== 'string') return null;
  const corporationId = yamlNumber(n.text, 'corpID');
  const applicantId = yamlNumber(n.text, 'charID');
  const atMs = Date.parse(n.timestamp);
  if (corporationId === null || applicantId === null || !Number.isFinite(atMs)) return null;
  return { corporationId, applicantId, atMs };
}

export function newApplications(
  notifications: readonly EsiNotification[],
  highWaterId: number | null,
  enabledAt: number
): CorpApplication[] {
  if (highWaterId === null) return [];
  const out: CorpApplication[] = [];
  for (const n of notifications) {
    if (n.notification_id <= highWaterId) continue;
    const app = parseCorpApplication(n);
    if (app && app.atMs > enabledAt) out.push(app);
  }
  return out;
}

export interface ZkillRef {
  killmailId: number;
  hash: string;
  value: number | null;
}

export function parseZkillRefs(body: unknown): ZkillRef[] | null {
  if (!Array.isArray(body)) return null;
  const refs: ZkillRef[] = [];
  for (const entry of body) {
    if (!isPlainRecord(entry) || !isPlainRecord(entry.zkb)) continue;
    const { killmail_id: id } = entry;
    const { hash } = entry.zkb;
    if (isFiniteNumber(id) && id > 0 && typeof hash === 'string' && hash) {
      refs.push({ killmailId: id, hash, value: num(entry.zkb.totalValue) });
    }
  }
  return body.length > 0 && refs.length === 0 ? null : refs;
}

export interface KillFeedPlan {
  toPost: ZkillRef[];
  baseline: number | null;
}

export function planKillFeed(
  refs: readonly ZkillRef[],
  lastKillmailId: number | null
): KillFeedPlan {
  if (refs.length === 0) return { toPost: [], baseline: null };
  if (lastKillmailId === null) {
    return { toPost: [], baseline: Math.max(...refs.map((r) => r.killmailId)) };
  }
  const fresh = refs
    .filter((r) => r.killmailId > lastKillmailId)
    .sort((a, b) => a.killmailId - b.killmailId);
  return { toPost: fresh.slice(0, KILL_FEED_PER_RUN), baseline: null };
}

export interface KillmailFacts {
  victimCharacterId: number | null;
  victimCorporationId: number | null;
  shipTypeId: number | null;
  systemId: number | null;
}

export function killmailFacts(body: unknown): KillmailFacts | null {
  if (!isPlainRecord(body) || !isPlainRecord(body.victim)) return null;
  return {
    victimCharacterId: num(body.victim.character_id),
    victimCorporationId: num(body.victim.corporation_id),
    shipTypeId: num(body.victim.ship_type_id),
    systemId: num(body.solar_system_id),
  };
}

export function killSummary(
  killmailId: number,
  corporationId: number,
  facts: KillmailFacts,
  value: number | null,
  names: ReadonlyMap<number, string>
): KillSummary {
  const side = facts.victimCorporationId === corporationId ? 'loss' : 'kill';
  const pilotId = facts.victimCharacterId;
  return {
    killmailId,
    side,
    pilot: (pilotId !== null ? names.get(pilotId) : undefined) ?? 'Unknown',
    ship: (facts.shipTypeId !== null ? names.get(facts.shipTypeId) : undefined) ?? 'a ship',
    system: (facts.systemId !== null ? names.get(facts.systemId) : undefined) ?? 'space',
    value,
  };
}
