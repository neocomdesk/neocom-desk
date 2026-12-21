import { describe, expect, it } from 'vitest';
import type { DiscordInstall } from '../../../../functions/src/discordInstallModel';
import {
  hasDuplicateRoles,
  discordErrorKey,
  formFromInstall,
  formIsDirty,
  formToPatch,
  pickerItems,
} from './discordSettingsForm';

const INSTALL: DiscordInstall = {
  guildId: '100000000000000001',
  applicationId: '200000000000000002',
  corporationId: 98000001,
  channels: { officer: '300000000000000003', kills: '300000000000000004' },
  roles: { corpMember: '400000000000000005' },
  features: { vettingInvite: true, popOre: false },
  startedBy: { characterId: 1, name: 'Director' },
  guildName: 'Test Server',
  connectedByDiscordUserId: '500000000000000006',
  connectedAt: 1,
  updatedAt: 2,
};

describe('formFromInstall', () => {
  it('fills every feed and role, unset ones as null', () => {
    const form = formFromInstall(INSTALL);
    expect(form.channels).toEqual({
      officer: '300000000000000003',
      structures: null,
      pops: null,
      fleetOps: null,
      kills: '300000000000000004',
    });
    expect(form.roles).toEqual({
      corpMember: '400000000000000005',
      guestMiner: null,
      public: null,
    });
    expect(form.features).toEqual({ vettingInvite: true, popOre: false });
  });
});

describe('formIsDirty and formToPatch', () => {
  it('is clean and patches nothing when unchanged', () => {
    const form = formFromInstall(INSTALL);
    expect(formIsDirty(form, INSTALL)).toBe(false);
    expect(formToPatch(form, INSTALL)).toEqual({});
  });

  it('patches only the changed channel, role and feature, clearing with null', () => {
    const form = formFromInstall(INSTALL);
    const next = {
      channels: { ...form.channels, officer: null, pops: '300000000000000009' },
      roles: { ...form.roles, public: '400000000000000008' },
      features: { ...form.features, popOre: true },
    };
    expect(formIsDirty(next, INSTALL)).toBe(true);
    expect(formToPatch(next, INSTALL)).toEqual({
      channels: { officer: null, pops: '300000000000000009' },
      roles: { public: '400000000000000008' },
      features: { popOre: true },
    });
  });
});

describe('hasDuplicateRoles', () => {
  it('flags one role picked for two settings, ignoring unset ones', () => {
    const form = formFromInstall(INSTALL);
    expect(hasDuplicateRoles(form)).toBe(false);
    expect(
      hasDuplicateRoles({ ...form, roles: { ...form.roles, guestMiner: '400000000000000005' } })
    ).toBe(true);
  });
});

describe('pickerItems', () => {
  const items = [{ id: '1', name: 'general' }];

  it('lists the server items as they are when the saved one is there', () => {
    expect(pickerItems(items, '1')).toEqual(items);
    expect(pickerItems(items, null)).toEqual(items);
  });

  it('keeps a saved id the server no longer has, marked missing', () => {
    expect(pickerItems(items, '2')).toEqual([...items, { id: '2', name: '', missing: true }]);
  });
});

describe('discordErrorKey', () => {
  it('maps known reasons and falls back to generic', () => {
    expect(discordErrorKey('bot-removed')).toBe('corp.discord.errors.bot-removed');
    expect(discordErrorKey('role-required')).toBe('corp.discord.errors.role-required');
    expect(discordErrorKey('mystery')).toBe('corp.discord.errors.generic');
    expect(discordErrorKey(null)).toBe('corp.discord.errors.generic');
  });
});
