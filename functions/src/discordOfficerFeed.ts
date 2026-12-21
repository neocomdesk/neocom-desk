import { isFiniteNumber, isPlainRecord } from './guards.js';
import type { EsiNotification } from './eveNotificationSelection.js';
import {
  cleanName,
  discordEmbed,
  EMBED_COLORS,
  formatIsk,
  typeImage,
  type DiscordMessage,
} from './discordFormat.js';

export const CORP_APPLICATION_TYPE = 'CorpAppNewMsg';
export const KILL_FEED_PER_RUN = 5;

const num = (v: unknown): number | null => (isFiniteNumber(v) && v > 0 ? v : null);
const timestamp = (v: unknown): number | null => {
  const ms = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? ms : null;
};

export const applicationKey = (corporationId: number, applicantId: number): string =>
  `app-${corporationId}-${applicantId}`;
export const claimKey = (killmailId: number): string => `claim-${killmailId}`;
export const killKey = (killmailId: number): string => `kill-${killmailId}`;

export function applicantMessage(name: string, appUrl: string): string {
  return `New applicant ${cleanName(name) || 'unknown'}. Review vetting in Neocom Desk: ${appUrl}/corp/vetting`;
}

export interface ClaimSummary {
  pilot: string;
  ship: string;
  amount: number | null;
  system: string | null;
  hullTypeId: number;
}

export function claimMessage(
  claim: ClaimSummary,
  killmailId: number,
  appUrl: string
): DiscordMessage {
  const ship = cleanName(claim.ship) || 'a ship';
  return {
    content: 'New SRP claim to review.',
    embeds: [
      discordEmbed({
        title: `SRP claim: ${ship}`,
        url: `${appUrl}/corp/srp?claim=${killmailId}`,
        color: EMBED_COLORS.srp,
        description: `**${formatIsk(claim.amount)}** \u00b7 ${cleanName(claim.pilot) || 'a pilot'}`,
        fields: [['System', cleanName(claim.system ?? '')]],
        thumbnail: typeImage(claim.hullTypeId, 'render'),
      }),
    ],
  };
}

export interface LossSummary extends ZkillRef {
  pilot: string;
  ship: string;
  system: string;
  shipTypeId: number | null;
}

export function lossMessage(loss: LossSummary, appUrl: string): DiscordMessage {
  const pilot = cleanName(loss.pilot) || 'Unknown';
  const ship = cleanName(loss.ship) || 'a ship';
  return {
    content: `Loss: ${pilot} lost ${ship}`,
    embeds: [
      discordEmbed({
        title: `${pilot} lost ${ship}`,
        url: `${appUrl}/?info=killmail-${loss.killmailId}-${loss.hash}`,
        color: EMBED_COLORS.loss,
        fields: [
          ['System', cleanName(loss.system)],
          ['Value', formatIsk(loss.value)],
        ],
        thumbnail: loss.shipTypeId === null ? null : typeImage(loss.shipTypeId, 'render'),
      }),
    ],
  };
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
  if (lastKillmailId === null) {
    return { toPost: [], baseline: Math.max(0, ...refs.map((r) => r.killmailId)) };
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
  killedAt: number | null;
}

export function killmailFacts(body: unknown): KillmailFacts | null {
  if (!isPlainRecord(body) || !isPlainRecord(body.victim)) return null;
  return {
    victimCharacterId: num(body.victim.character_id),
    victimCorporationId: num(body.victim.corporation_id),
    shipTypeId: num(body.victim.ship_type_id),
    systemId: num(body.solar_system_id),
    killedAt: timestamp(body.killmail_time),
  };
}

export function lossSummary(
  ref: ZkillRef,
  facts: KillmailFacts,
  names: ReadonlyMap<number, string>
): LossSummary {
  const pilotId = facts.victimCharacterId;
  return {
    ...ref,
    pilot: (pilotId !== null ? names.get(pilotId) : undefined) ?? 'Unknown',
    ship: (facts.shipTypeId !== null ? names.get(facts.shipTypeId) : undefined) ?? 'a ship',
    system: (facts.systemId !== null ? names.get(facts.systemId) : undefined) ?? '',
    shipTypeId: facts.shipTypeId,
  };
}
