import { describe, expect, it, vi } from 'vitest';
import {
  checkFeedbackLimits,
  feedbackPost,
  parseFeedbackInput,
  submitFeedback,
  type FeedbackDeps,
} from './feedback.js';

const VALID = { kind: 'bug', message: 'It broke', version: 'neocom-desk@1+abc' };

describe('parseFeedbackInput', () => {
  it('trims, and drops an empty contact and page', () => {
    expect(
      parseFeedbackInput({ ...VALID, message: '  It broke ', contact: ' ', page: '' })
    ).toEqual(VALID);
  });

  it.each([
    null,
    {},
    { ...VALID, kind: 'rant' },
    { ...VALID, message: '   ' },
    { ...VALID, message: 'x'.repeat(1501) },
    { ...VALID, contact: 'x'.repeat(65) },
    { ...VALID, page: 'x'.repeat(201) },
    { ...VALID, version: 7 },
  ])('rejects %j', (input) => {
    expect(() => parseFeedbackInput(input)).toThrow('Invalid feedback');
  });
});

describe('feedbackPost', () => {
  it('pings nobody, whatever the message says', () => {
    const post = feedbackPost(parseFeedbackInput({ ...VALID, message: '@everyone' }), 'UA');
    expect(post.allowed_mentions).toEqual({ parse: [] });
  });

  it('keeps a masked link from hiding its address', () => {
    const post = feedbackPost(
      parseFeedbackInput({ ...VALID, message: '[safe](https://x.test)', contact: '[me]' }),
      ''
    );
    expect(post.embeds[0].description).toBe('\\[safe\\]\\(https://x.test\\)');
    expect(post.embeds[0].fields[0].value).toBe('\\[me\\]');
  });

  it('carries only the fields it was given', () => {
    const post = feedbackPost(parseFeedbackInput({ ...VALID, page: '/wallet/balance' }), '');
    expect(post.embeds[0].fields.map((field) => field.name)).toEqual(['Page', 'Version']);
  });
});

describe('checkFeedbackLimits', () => {
  const now = 1_000_000_000;

  it('allows a first report and counts it for the caller and everyone', () => {
    const next = { windowStart: now, lastAt: now, count: 1 };
    expect(checkFeedbackLimits(null, null, now)).toEqual({ caller: next, everyone: next });
  });

  it('stops a caller after ten in a day', () => {
    const full = { windowStart: now, lastAt: now, count: 10 };
    expect(checkFeedbackLimits(full, null, now + 1)).toBeNull();
    expect(checkFeedbackLimits(full, null, now + 86_400_000)).not.toBeNull();
  });

  it('stops everyone after two hundred in a day', () => {
    const full = { windowStart: now, lastAt: now, count: 200 };
    expect(checkFeedbackLimits(null, full, now + 1)).toBeNull();
  });
});

describe('submitFeedback', () => {
  const deps = (over: Partial<FeedbackDeps> = {}): FeedbackDeps => ({
    claim: vi.fn(async () => true),
    webhookUrl: () => 'https://discord.test/hook',
    fetch: vi.fn(async () => new Response(null, { status: 200 })),
    ...over,
  });
  const call = { data: VALID, caller: 'hash', userAgent: 'UA', now: 5 };

  it('posts to the webhook', async () => {
    const d = deps();
    await expect(submitFeedback(call, d)).resolves.toEqual({ sent: true });
    expect(d.claim).toHaveBeenCalledWith('hash', 5);
    expect(d.fetch).toHaveBeenCalledWith(
      'https://discord.test/hook?wait=true',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('refuses a caller over the limit without posting', async () => {
    const d = deps({ claim: vi.fn(async () => false) });
    await expect(submitFeedback(call, d)).rejects.toMatchObject({ code: 'resource-exhausted' });
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['no webhook is set', deps({ webhookUrl: () => '' })],
    ['Discord refuses', deps({ fetch: async () => new Response(null, { status: 500 }) })],
    ['Discord is unreachable', deps({ fetch: async () => Promise.reject(new Error('net')) })],
  ])('fails loudly when %s', async (_name, d) => {
    await expect(submitFeedback(call, d)).rejects.toMatchObject({ code: 'unavailable' });
  });
});
