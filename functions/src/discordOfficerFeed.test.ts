import { describe, expect, it } from 'vitest';
import {
  applicantMessage,
  applicationKey,
  claimMessage,
  lossMessage,
  lossSummary,
  killmailFacts,
  newApplications,
  parseCorpApplication,
  parseZkillRefs,
  planKillFeed,
} from './discordOfficerFeed.js';
import { cleanName, discordEmbed, formatIsk, postBody } from './discordFormat.js';

const APP_URL = 'https://neocomdesk.com';
const note = (id: number, text: string, timestamp = '2026-12-20T12:00:00Z') => ({
  notification_id: id,
  type: 'CorpAppNewMsg',
  timestamp,
  text,
});
const TEXT = 'applicationText: I hate Jita and @everyone\ncharID: 91000001\ncorpID: 98000001\n';

describe('post body', () => {
  it('never allows a mention to resolve', () => {
    expect(postBody('hi @everyone').allowed_mentions).toEqual({ parse: [] });
  });
  it('strips markup and mention characters from names', () => {
    expect(cleanName('  *Bad* <@123>  `x`\nname ')).toBe('Bad 123 x name');
  });
});

describe('formatIsk', () => {
  it('shortens', () => {
    expect(formatIsk(1_250_000_000)).toBe('1.25B ISK');
    expect(formatIsk(42_300_000)).toBe('42.3M ISK');
    expect(formatIsk(null)).toBe('unpriced');
  });
});

describe('applications', () => {
  it('reads ids and never the application text', () => {
    const app = parseCorpApplication(note(1, TEXT));
    expect(app).toEqual({
      corporationId: 98000001,
      applicantId: 91000001,
      atMs: Date.parse('2026-12-20T12:00:00Z'),
    });
    expect(applicantMessage('Pilot One', APP_URL)).not.toMatch(/Jita/);
    expect(applicantMessage('Pilot One', APP_URL)).toBe(
      'New applicant Pilot One. Review vetting in Neocom Desk: https://neocomdesk.com/corp/vetting'
    );
  });
  it('ignores other types and malformed text', () => {
    expect(parseCorpApplication({ ...note(1, TEXT), type: 'Other' })).toBeNull();
    expect(parseCorpApplication(note(1, 'charID: 5\n'))).toBeNull();
  });
  it('selects only new notifications after enablement', () => {
    const at = Date.parse('2026-12-20T00:00:00Z');
    const list = [note(5, TEXT), note(9, TEXT), note(10, TEXT, '2026-12-19T00:00:00Z')];
    expect(newApplications(list, 5, at)).toHaveLength(1);
    expect(newApplications(list, null, at)).toEqual([]);
  });
  it('keys two officers receiving the same application the same', () => {
    const a = parseCorpApplication(note(1, TEXT, '2026-12-20T12:00:00Z'));
    const b = parseCorpApplication(note(2, TEXT, '2026-12-20T12:00:03Z'));
    expect(applicationKey(a!.corporationId, a!.applicantId)).toBe(
      applicationKey(b!.corporationId, b!.applicantId)
    );
  });
});

describe('claims', () => {
  const claim = { pilot: 'P', ship: 'Drake', amount: 30_000_000, system: 'Efa', hullTypeId: 24698 };

  it('carries the claim on a card that links the queue', () => {
    expect(claimMessage(claim, 77, APP_URL)).toEqual({
      content: 'New SRP claim to review.',
      embeds: [
        {
          title: 'SRP claim: Drake',
          url: 'https://neocomdesk.com/corp/srp?claim=77',
          color: expect.any(Number),
          fields: [
            { name: 'Pilot', value: 'P', inline: true },
            { name: 'Ship', value: 'Drake', inline: true },
            { name: 'Amount', value: '30.0M ISK', inline: true },
            { name: 'System', value: 'Efa', inline: true },
          ],
          thumbnail: { url: 'https://images.evetech.net/types/24698/render?size=128' },
        },
      ],
    });
  });

  it('leaves out a system it could not name and says unpriced', () => {
    const [embed] = claimMessage({ ...claim, system: null, amount: null }, 1, APP_URL).embeds;
    expect(embed.fields.map((f) => f.name)).toEqual(['Pilot', 'Ship', 'Amount']);
    expect(embed.fields[2].value).toBe('unpriced');
  });
});

describe('kill feed', () => {
  const refs = parseZkillRefs([
    { killmail_id: 30, zkb: { hash: 'c' } },
    { killmail_id: 10, zkb: { hash: 'a' } },
    { killmail_id: 20, zkb: { hash: 'b' } },
    { nonsense: true },
  ])!;
  it('baselines on first sight without posting', () => {
    expect(planKillFeed(refs, null)).toEqual({ toPost: [], baseline: 30 });
  });
  it('baselines an empty list at zero so the first later kill is posted', () => {
    expect(planKillFeed([], null)).toEqual({ toPost: [], baseline: 0 });
  });
  it('posts new ones oldest first, capped', () => {
    expect(planKillFeed(refs, 10).toPost.map((r) => r.killmailId)).toEqual([20, 30]);
    const many = Array.from({ length: 9 }, (_, i) => ({
      killmailId: 100 + i,
      hash: 'h',
      value: null,
    }));
    expect(planKillFeed(many, 99).toPost).toHaveLength(5);
  });
  it('rejects a body that is not a killmail list', () => {
    expect(parseZkillRefs({ error: 'x' })).toBeNull();
    expect(parseZkillRefs([{ a: 1 }])).toBeNull();
    expect(parseZkillRefs([])).toEqual([]);
  });
  it('names the loss and links the killmail window in the app', () => {
    const facts = killmailFacts({
      victim: { character_id: 1, corporation_id: 98000001, ship_type_id: 587 },
      solar_system_id: 30000142,
    })!;
    const names = new Map([
      [1, 'Pilot'],
      [587, 'Rifter'],
      [30000142, 'Jita'],
    ]);
    const message = lossMessage(
      lossSummary({ killmailId: 5, hash: 'ab12', value: 1e6 }, facts, names),
      APP_URL
    );
    expect(message.content).toBe('Loss: Pilot lost Rifter.');
    expect(message.embeds[0].url).toBe(`${APP_URL}/?info=killmail-5-ab12`);
    expect(message.embeds[0].fields.map((f) => f.value)).toEqual([
      'Pilot',
      'Rifter',
      'Jita',
      formatIsk(1e6),
    ]);
    expect(message.embeds[0].thumbnail?.url).toContain('types/587/render');
  });
});

describe('discordEmbed', () => {
  it('stays inside the Discord limits and drops empty values', () => {
    const embed = discordEmbed({
      title: 't'.repeat(300),
      url: APP_URL,
      color: 1,
      fields: [
        ['Empty', ''],
        ...Array.from({ length: 30 }, (_, i): [string, string] => [`f${i}`, 'v'.repeat(2000)]),
      ],
    });
    expect(embed.title).toHaveLength(256);
    expect(embed.fields.length).toBeLessThanOrEqual(25);
    expect(embed.fields.every((f) => f.value.length > 0 && f.value.length <= 1024)).toBe(true);
    const total = embed.fields.reduce((n, f) => n + f.name.length + f.value.length, 256);
    expect(total).toBeLessThanOrEqual(6000);
  });
});
