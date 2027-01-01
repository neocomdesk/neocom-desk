import { HttpsError } from 'firebase-functions/v2/https';
import { NO_MENTIONS } from './discordFormat.js';
import {
  FEEDBACK_CONTACT_MAX,
  FEEDBACK_KINDS,
  FEEDBACK_MESSAGE_MAX,
  type FeedbackInput,
  type FeedbackKind,
} from './feedbackShared.js';
import { isPlainRecord } from './guards.js';
import { DAY_MS } from './timeConstants.js';
import { checkWindowLimit, type CallerState, type WindowLimit } from './windowLimit.js';

export const FEEDBACK_LIMITS = 'feedbackLimits';
export const CALLER_LIMIT: WindowLimit = { gapMs: 0, perWindow: 10, windowMs: DAY_MS };
export const EVERYONE_LIMIT: WindowLimit = { gapMs: 0, perWindow: 200, windowMs: DAY_MS };

const PAGE_MAX = 200;
const VERSION_MAX = 100;
const USER_AGENT_MAX = 300;
const POST_TIMEOUT_MS = 10_000;

const KIND_LOOK: Record<FeedbackKind, { title: string; color: number }> = {
  bug: { title: 'Bug', color: 0xf0454b },
  idea: { title: 'Idea', color: 0x57c7f4 },
  other: { title: 'Feedback', color: 0x7fbf6a },
};

function text(value: unknown, max: number): string | null {
  if (value === undefined) return '';
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : null;
}

export function parseFeedbackInput(data: unknown): FeedbackInput {
  const record = isPlainRecord(data) ? data : {};
  const kind = FEEDBACK_KINDS.find((candidate) => candidate === record.kind);
  const message = text(record.message, FEEDBACK_MESSAGE_MAX);
  const version = text(record.version, VERSION_MAX);
  const contact = text(record.contact, FEEDBACK_CONTACT_MAX);
  const page = text(record.page, PAGE_MAX);
  if (!kind || !message || !version || contact === null || page === null) {
    throw new HttpsError('invalid-argument', 'Invalid feedback');
  }
  return { kind, message, version, ...(contact && { contact }), ...(page && { page }) };
}

const escapeMarkdown = (value: string) => value.replace(/[\\*_~`|>#[\]()<]/g, '\\$&');

export function feedbackPost(input: FeedbackInput, userAgent: string) {
  const fields = [
    ['Discord name', input.contact],
    ['Page', input.page],
    ['Version', input.version],
    ['Browser', userAgent.slice(0, USER_AGENT_MAX)],
  ].flatMap(([name, value]) =>
    value ? [{ name: name as string, value: escapeMarkdown(value) }] : []
  );
  const { title, color } = KIND_LOOK[input.kind];
  return {
    allowed_mentions: NO_MENTIONS,
    embeds: [{ title, color, description: escapeMarkdown(input.message), fields }],
  };
}

export function checkFeedbackLimits(
  caller: CallerState | null,
  everyone: CallerState | null,
  now: number
): { caller: CallerState; everyone: CallerState } | null {
  const own = checkWindowLimit(caller, now, CALLER_LIMIT);
  const all = checkWindowLimit(everyone, now, EVERYONE_LIMIT);
  return own.ok && all.ok ? { caller: own.next, everyone: all.next } : null;
}

export interface FeedbackDeps {
  claim: (caller: string, now: number) => Promise<boolean>;
  webhookUrl: () => string;
  fetch: typeof fetch;
}

export interface FeedbackCall {
  data: unknown;
  caller: string;
  userAgent: string;
  now: number;
}

export async function submitFeedback(
  { data, caller, userAgent, now }: FeedbackCall,
  deps: FeedbackDeps
): Promise<{ sent: true }> {
  const input = parseFeedbackInput(data);
  const url = deps.webhookUrl();
  if (!url) throw new HttpsError('unavailable', 'Feedback is not set up');
  if (!(await deps.claim(caller, now))) {
    throw new HttpsError('resource-exhausted', 'Too much feedback just now');
  }
  const response = await deps
    .fetch(`${url}?wait=true`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(feedbackPost(input, userAgent)),
      signal: AbortSignal.timeout(POST_TIMEOUT_MS),
    })
    .catch(() => null);
  if (!response?.ok) throw new HttpsError('unavailable', 'Discord did not take the message');
  return { sent: true };
}
