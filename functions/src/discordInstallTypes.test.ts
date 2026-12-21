import { describe, expect, it } from 'vitest';
import { DEFAULT_DISCORD_FEATURES } from './discordInstallModel.js';
import {
  applyDiscordInstallPatch,
  parseDiscordInstallPatch,
  patchedIds,
} from './discordInstallTypes.js';
import type { DiscordInstall } from './discordInstallModel.js';

const INSTALL: DiscordInstall = {
  guildId: '900000000000000001',
  applicationId: '1584309525375094886',
  corporationId: 98000001,
  channels: { officer: '800000000000000001' },
  roles: {},
  features: DEFAULT_DISCORD_FEATURES,
  startedBy: { characterId: 1, name: 'A' },
  connectedByDiscordUserId: '700000000000000001',
  connectedAt: 1,
  updatedAt: 1,
};

describe('parseDiscordInstallPatch', () => {
  it('accepts channels, roles and features, and null to clear', () => {
    expect(
      parseDiscordInstallPatch({
        channels: { pops: '800000000000000002', officer: null },
        roles: { corpMember: '600000000000000001' },
        features: { popOre: true },
      })
    ).toEqual({
      channels: { pops: '800000000000000002', officer: null },
      roles: { corpMember: '600000000000000001' },
      features: { popOre: true },
    });
  });

  it.each([
    [{ channels: { nope: '800000000000000002' } }],
    [{ channels: { pops: 'general' } }],
    [{ roles: { admin: '600000000000000001' } }],
    [{ features: { vettingInvite: 'yes' } }],
    [{ features: { other: true } }],
    [{ extra: {} }],
    ['x'],
  ])('rejects %j', (bad) => {
    expect(() => parseDiscordInstallPatch(bad)).toThrow();
  });
});

describe('applyDiscordInstallPatch', () => {
  it('sets, clears and merges without touching what the patch omits', () => {
    const next = applyDiscordInstallPatch(
      INSTALL,
      { channels: { pops: '800000000000000002', officer: null }, features: { popOre: true } },
      50
    );
    expect(next.channels).toEqual({ pops: '800000000000000002' });
    expect(next.features).toEqual({ vettingInvite: true, popOre: true });
    expect(next.updatedAt).toBe(50);
    expect(next.guildId).toBe(INSTALL.guildId);
    expect(INSTALL.channels).toEqual({ officer: '800000000000000001' });
  });

  it('lists the ids a patch sets, never the cleared ones', () => {
    expect(patchedIds({ channels: { pops: '8', officer: null }, roles: { public: '6' } })).toEqual({
      channels: ['8'],
      roles: ['6'],
    });
  });
});
