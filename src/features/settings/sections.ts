import { SETTINGS_TABS } from '@/app/pageTabs';

export type SettingsSectionId = (typeof SETTINGS_TABS)['tabs'][number]['id'];

export interface SettingsGroup {
  readonly id: 'preferences' | 'defaults' | 'account' | 'data';
  readonly labelKey: string;
  readonly sections: readonly SettingsSectionId[];
}

export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
  {
    id: 'preferences',
    labelKey: 'settings.groups.preferences',
    sections: ['display', 'notifications'],
  },
  {
    id: 'defaults',
    labelKey: 'settings.groups.defaults',
    sections: [
      'industry',
      'pi',
      'market',
      'miningTax',
      'fleets',
      'characters',
      'corporation',
      'discord',
      'travel',
    ],
  },
  {
    id: 'account',
    labelKey: 'settings.groups.account',
    sections: ['permissions', 'sync', 'app', 'device'],
  },
  {
    id: 'data',
    labelKey: 'settings.groups.data',
    sections: ['dataAge', 'offline', 'activity'],
  },
];

const CHARACTER_BOUND_SECTIONS: readonly SettingsSectionId[] = [
  'notifications',
  'characters',
  'corporation',
  'discord',
  'permissions',
  'sync',
];

export function isHiddenFromVisitor(id: SettingsSectionId): boolean {
  return CHARACTER_BOUND_SECTIONS.includes(id);
}

export function visibleSettingsGroups(access: {
  corp: boolean;
  discord: boolean;
  visitor: boolean;
}): SettingsGroup[] {
  const allowed = (id: SettingsSectionId) =>
    (id !== 'corporation' || access.corp) &&
    (id !== 'discord' || access.discord) &&
    !(access.visitor && isHiddenFromVisitor(id));
  return SETTINGS_GROUPS.map((group) => ({ ...group, sections: group.sections.filter(allowed) }));
}

const LABEL_KEYS = new Map<string, string>(SETTINGS_TABS.tabs.map((tab) => [tab.id, tab.labelKey]));

export const settingsSectionLabelKey = (id: string) => LABEL_KEYS.get(id) ?? id;
