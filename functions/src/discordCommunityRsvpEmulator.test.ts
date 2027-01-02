import { afterAll, beforeEach, expect, it } from 'vitest';
import { COMMUNITIES_COLLECTION, COMMUNITY_MEMBERS_COLLECTION } from './communities.js';
import { COMMUNITY_MEMBERS_ONLY, rsvpHandler } from './discordCommunityRsvp.js';
import { InteractionType, type Interaction } from './discordInteractions.js';
import { DISCORD_PERSONAL_LINKS } from './discordPersonalLink.js';
import { discordLinkKey } from './discordLinkToken.js';
import { listCollection, opRef } from './fleetOpsDocs.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';
import { uidForCharacter } from './verifyEveToken.js';

const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const USER = '700000000000000001';
const PILOT = 10;
const OP = 'op1234567890';
const COMMUNITY = 'community1';
const T0 = Date.parse('2027-01-01T12:00:00Z');

const patched: unknown[] = [];

const handler = rsvpHandler({
  db,
  now: () => T0,
  linkKey: () => discordLinkKey(Buffer.alloc(32, 3)),
  log: () => undefined,
  rest: async (_app, _method, _path, body) => {
    patched.push(body);
    return null;
  },
});

const press = async (answer: string) => {
  const interaction: Interaction = {
    type: InteractionType.Component,
    application_id: APP.id,
    guild_id: '900000000000000001',
    channel_id: '800000000000000001',
    member: { user: { id: USER, username: 'kesh' } },
    message: { id: '600000000000000001', embeds: [{ title: 'Op', fields: [] }] },
    data: { custom_id: `rsvp:${OP}:${answer}` },
  };
  const response = await handler(interaction, APP);
  return response.followUp ? response.followUp() : response;
};

const said = async (answer: string) => String((await press(answer)).data?.content);

const entry = () => listCollection(opRef(db, OP), 'signup').doc(String(PILOT));

const linkPilot = () =>
  db.collection(DISCORD_PERSONAL_LINKS).doc(`${APP.id}:${PILOT}`).set({
    applicationId: APP.id,
    discordUserId: USER,
    characterId: PILOT,
    ownerHash: 'h10',
  });

const joinCommunity = () =>
  db
    .collection(COMMUNITIES_COLLECTION)
    .doc(COMMUNITY)
    .collection(COMMUNITY_MEMBERS_COLLECTION)
    .doc(uidForCharacter(PILOT))
    .set({ ownerHash: 'h10' });

emulatorSuite('Community RSVP buttons', () => {
  beforeEach(async () => {
    await clearEmulator();
    patched.length = 0;
    await opRef(db, OP).set({
      audience: { kind: 'community', id: COMMUNITY },
      deletedAt: null,
      endedAt: null,
      startsAt: T0 + 3_600_000,
      lastReadAt: null,
      updatedAt: T0,
      signUpCount: 1,
      takesSignUps: true,
    });
    await entry().set({ characterId: PILOT, answer: 'coming' });
  });
  afterAll(clearEmulator);

  it('offers linking to an unlinked Discord account', async () => {
    const reply = await press('maybe');
    expect(reply.data?.content).toContain('press the button again');
    expect((await entry().get()).get('answer')).toBe('coming');
  });

  it('refuses a linked Character that is not a Member', async () => {
    await linkPilot();
    await expect(said('no')).resolves.toBe(COMMUNITY_MEMBERS_ONLY);
    expect((await entry().get()).exists).toBe(true);
    expect(patched).toHaveLength(0);
  });

  it("changes a Member's sign-up and shows the count on the post", async () => {
    await linkPilot();
    await joinCommunity();
    await expect(said('maybe')).resolves.toBe('You are down as maybe.');
    expect((await entry().get()).get('answer')).toBe('maybe');
    expect(JSON.stringify(patched[0])).toContain('0 coming');
    expect(JSON.stringify(patched[0])).toContain('1 maybe');
  });

  it('changes nothing once sign-ups are turned off', async () => {
    await linkPilot();
    await joinCommunity();
    await opRef(db, OP).update({ takesSignUps: false });
    await expect(said('maybe')).resolves.toContain('closed');
    expect((await entry().get()).get('answer')).toBe('coming');
  });

  it('sends a Member with no sign-up into the app', async () => {
    await linkPilot();
    await joinCommunity();
    await entry().delete();
    await expect(said('coming')).resolves.toContain(`/fleets/${OP}`);
    expect(patched).toHaveLength(0);
  });
});
