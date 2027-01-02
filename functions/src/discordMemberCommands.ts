import type { Firestore } from 'firebase-admin/firestore';
import { chunk, IN_QUERY_LIMIT } from './chunk.js';
import { minerIdFor } from './corpTaxBookDonationMatch.js';
import { activeBook, liveRunningAccountFor, loadReaderMiners } from './corpTaxBookStore.js';
import { appUrlOf, type DiscordApp } from './discordApps.js';
import type { DiscordInstall } from './discordInstallModel.js';
import { installOfGuild } from './discordInstallStore.js';
import {
  deferReply,
  ephemeralReply,
  type Interaction,
  type InteractionHandler,
  type InteractionResponse,
} from './discordInteractions.js';
import { BUTTON_LABEL, NOT_CONNECTED } from './discordLinkInteractions.js';
import { linkGroup, linkRef, readDiscordLink, type DiscordLink } from './discordLinkStore.js';
import { cleanName, formatIsk, stamp } from './discordFormat.js';
import { corporationPops } from './discordPopRun.js';
import { parseRsvpId, type RsvpAnswer } from './discordPostMessages.js';
import { corporationOps, upcomingOps } from './fleetOpsDocs.js';
import { answerFleetSignUp, type SignUpAnswerOutcome } from './fleetOpsStore.js';
import { isFiniteNumber } from './guards.js';
import { claimsOf, OPEN_SRP_STATES } from './srpStore.js';
import type { SrpClaimState } from './srpTypes.js';
import { DAY_MS, MINUTE_MS } from './timeConstants.js';

export const TAX_COMMAND = 'tax';
export const SRP_COMMAND = 'srp';
export const POPS_COMMAND = 'pops';
export const OPS_COMMAND = 'ops';

const LISTED = 10;
export const TAX_COOLDOWN_MS = MINUTE_MS / 2;
const POPS_AHEAD_MS = 7 * DAY_MS;

export interface MemberCommandDeps {
  db: Firestore;
  now: () => number;
}

interface Asker {
  install: DiscordInstall;
  link: DiscordLink;
  characterIds: number[];
  appUrl: string;
}

export const NOT_LINKED = `Link your Character first: use the ${BUTTON_LABEL} button pinned in this server.`;
export const MEMBERS_ONLY = 'Only corporation members can see this.';
export const TAX_COOLDOWN = 'You just asked. Try again in half a minute.';

async function askerOf(
  db: Firestore,
  interaction: Interaction,
  app: DiscordApp
): Promise<Asker | InteractionResponse> {
  const guildId = interaction.guild_id;
  const userId = interaction.member?.user?.id;
  if (!guildId || !userId) return ephemeralReply('Use this in the server.');
  const install = await installOfGuild(db, guildId, app.id);
  if (!install) return ephemeralReply(NOT_CONNECTED);
  const link = await readDiscordLink(db, guildId, userId);
  const characterIds = link ? await linkGroup(db, link) : null;
  if (!link || !characterIds) return ephemeralReply(NOT_LINKED);
  return { install, link, characterIds, appUrl: appUrlOf(app) };
}

const isAsker = (value: Asker | InteractionResponse): value is Asker => 'link' in value;

type Audience = 'anyLink' | 'corpMember';

function askerCommand(
  deps: MemberCommandDeps,
  audience: Audience,
  answer: (asker: Asker, interaction: Interaction) => Promise<InteractionResponse>
): InteractionHandler {
  return async (interaction, app) => {
    const asker = await askerOf(deps.db, interaction, app);
    if (!isAsker(asker)) return asker;
    if (audience === 'corpMember' && asker.link.role !== 'corpMember') {
      return ephemeralReply(MEMBERS_ONLY);
    }
    return deferReply(() => answer(asker, interaction));
  };
}

async function claimTaxSlot(deps: MemberCommandDeps, link: DiscordLink): Promise<boolean> {
  const ref = linkRef(deps.db, link.guildId, link.discordUserId);
  return deps.db.runTransaction(async (tx) => {
    const last = (await tx.get(ref)).get('lastTaxAt') as unknown;
    const now = deps.now();
    if (typeof last === 'number' && now - last < TAX_COOLDOWN_MS) return false;
    tx.update(ref, { lastTaxAt: now });
    return true;
  });
}

export interface TaxStanding {
  keepsBook: boolean;
  owed: number;
  oldest: string | null;
}

export function taxReply(tax: TaxStanding, appUrl: string): string {
  if (!tax.keepsBook) return 'This corporation does not keep its moon tax in Neocom Desk.';
  if (tax.owed <= 0) return `You owe no moon tax. Details: ${appUrl}/mining/tax`;
  const since = tax.oldest ? `, unpaid since ${tax.oldest}` : '';
  return `You owe ${formatIsk(tax.owed)} in moon tax${since}. Details and how to pay: ${appUrl}/mining/tax`;
}

export interface OpenClaim {
  characterName: string;
  state: SrpClaimState;
  killedAt: number | null;
  amount: number | null;
}

const CLAIM_STATE: Partial<Record<SrpClaimState, string>> = {
  pending: 'Waiting for review',
  approved: 'Approved, not paid yet',
};

export function srpReply(claims: readonly OpenClaim[], appUrl: string): string {
  if (claims.length === 0) return `You have no open SRP claims. ${appUrl}/srp`;
  const lines = claims.slice(0, LISTED).map((c) => {
    const when = c.killedAt === null ? '' : ` lost ${stamp(c.killedAt, 'R')}`;
    const amount = c.amount === null ? '' : `, ${formatIsk(c.amount)}`;
    return `- ${cleanName(c.characterName) || 'Your pilot'}${when}: ${CLAIM_STATE[c.state] ?? c.state}${amount}`;
  });
  const more = claims.length > LISTED ? [`and ${claims.length - LISTED} more`] : [];
  return [`Your open SRP claims:`, ...lines, ...more, `${appUrl}/srp`].join('\n');
}

export function popsReply(arrivals: readonly number[] | null, appUrl: string): string {
  if (arrivals === null) return 'This corporation does not keep its moons in Neocom Desk.';
  if (arrivals.length === 0) return `No moon pops in the next 7 days. ${appUrl}/corp/moons`;
  const lines = arrivals.slice(0, LISTED).map((at) => `- ${stamp(at, 'F')} (${stamp(at, 'R')})`);
  const more = arrivals.length > LISTED ? [`and ${arrivals.length - LISTED} more`] : [];
  return [
    `Moon pops in the next 7 days:`,
    ...lines,
    ...more,
    `Schedule: ${appUrl}/corp/moons`,
  ].join('\n');
}

export interface UpcomingOp {
  id: string;
  name: string;
  type: string;
  startsAt: number;
}

export function opsReply(ops: readonly UpcomingOp[], appUrl: string): string {
  if (ops.length === 0) return `No Fleet Ops are planned. ${appUrl}/fleets`;
  const lines = ops
    .slice(0, LISTED)
    .map(
      (op) =>
        `- **${cleanName(op.name) || 'Fleet Op'}** · ${cleanName(op.type)} · ${stamp(op.startsAt, 'F')} (${stamp(op.startsAt, 'R')}) ${appUrl}/fleets/${op.id}`
    );
  const more = ops.length > LISTED ? [`and ${ops.length - LISTED} more`] : [];
  return [`Upcoming Fleet Ops:`, ...lines, ...more].join('\n');
}

export function rsvpReply(answer: RsvpAnswer, outcome: SignUpAnswerOutcome, opUrl: string): string {
  if (outcome === 'gone') return 'This Fleet Op is no longer there.';
  if (outcome === 'over') return 'This Fleet Op is over.';
  if (outcome === 'closed') return 'Sign-ups are closed for this Fleet Op.';
  if (outcome === 'removed') return 'Your sign-up is removed.';
  if (outcome === 'answered') {
    return answer === 'coming' ? 'You are down as coming.' : 'You are down as maybe.';
  }
  return answer === 'no'
    ? 'You were not signed up.'
    : `Pick your ship to sign up in Neocom Desk, then use these buttons to change your answer: ${opUrl}`;
}

async function taxStanding(db: Firestore, asker: Asker): Promise<TaxStanding> {
  const corporationId = asker.install.corporationId;
  const book = await activeBook(db, corporationId);
  if (!book) return { keepsBook: false, owed: 0, oldest: null };
  const miners = await loadReaderMiners(db, corporationId);
  const minerIds = [...new Set(asker.characterIds.map((id) => minerIdFor(id, miners)))];
  const accounts = await Promise.all(
    minerIds.map((id) => liveRunningAccountFor(db, corporationId, book, id))
  );
  let owed = 0;
  let oldest: string | null = null;
  for (const account of accounts) {
    if (!account || account.owed <= 0) continue;
    owed += account.owed;
    if (account.oldest !== null && (oldest === null || account.oldest < oldest)) {
      oldest = account.oldest;
    }
  }
  return { keepsBook: true, owed, oldest };
}

async function openClaims(db: Firestore, asker: Asker): Promise<OpenClaim[]> {
  const claims = claimsOf(db, asker.install.corporationId);
  const snaps = await Promise.all(
    chunk(asker.characterIds, IN_QUERY_LIMIT).map((ids) =>
      claims.where('characterId', 'in', ids).get()
    )
  );
  return snaps
    .flatMap((snap) => snap.docs.map((doc) => doc.data()))
    .filter((c) => OPEN_SRP_STATES.includes(c.state as SrpClaimState))
    .map((c) => ({
      characterName: typeof c.characterName === 'string' ? c.characterName : '',
      state: c.state as SrpClaimState,
      killedAt: isFiniteNumber(c.killedAt) ? c.killedAt : null,
      amount: isFiniteNumber(c.amount) ? c.amount : null,
    }))
    .sort((a, b) => (b.killedAt ?? 0) - (a.killedAt ?? 0));
}

export function memberCommandHandlers(deps: MemberCommandDeps): Record<string, InteractionHandler> {
  return {
    [TAX_COMMAND]: askerCommand(deps, 'anyLink', async (asker) =>
      ephemeralReply(
        (await claimTaxSlot(deps, asker.link))
          ? taxReply(await taxStanding(deps.db, asker), asker.appUrl)
          : TAX_COOLDOWN
      )
    ),
    [SRP_COMMAND]: askerCommand(deps, 'corpMember', async (asker) =>
      ephemeralReply(srpReply(await openClaims(deps.db, asker), asker.appUrl))
    ),
    [POPS_COMMAND]: askerCommand(deps, 'corpMember', async (asker) => {
      const now = deps.now();
      const pops = await corporationPops(
        deps.db,
        asker.install.corporationId,
        now,
        now + POPS_AHEAD_MS
      );
      const arrivals = pops?.map((x) => Date.parse(x.chunkArrivalTime)) ?? null;
      return ephemeralReply(popsReply(arrivals, asker.appUrl));
    }),
    [OPS_COMMAND]: askerCommand(deps, 'corpMember', async (asker) => {
      const now = deps.now();
      const ops = upcomingOps(await corporationOps(deps.db, asker.install.corporationId, now), now);
      return ephemeralReply(opsReply(ops, asker.appUrl));
    }),
  };
}

export function rsvpButtonHandler(deps: MemberCommandDeps): InteractionHandler {
  return askerCommand(deps, 'anyLink', async (asker, interaction) => {
    const rsvp = parseRsvpId(interaction.data?.custom_id);
    if (!rsvp) return ephemeralReply('That button is not right.');
    const outcome = await answerFleetSignUp(
      deps,
      rsvp.opId,
      asker.characterIds,
      rsvp.answer === 'no' ? null : rsvp.answer
    );
    return ephemeralReply(rsvpReply(rsvp.answer, outcome, `${asker.appUrl}/fleets/${rsvp.opId}`));
  });
}
