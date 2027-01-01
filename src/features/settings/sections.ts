import { SETTINGS_TABS } from '@/app/pageTabs';

export type SettingsSectionId = (typeof SETTINGS_TABS)['tabs'][number]['id'];

export interface SettingsGroup {
  readonly id: 'preferences' | 'pages' | 'corporation' | 'account';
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
    id: 'pages',
    labelKey: 'settings.groups.pages',
    sections: ['industry', 'pi', 'market', 'miningTax', 'fleets', 'travel'],
  },
  {
    id: 'corporation',
    labelKey: 'settings.groups.corporation',
    sections: ['corporation', 'discord'],
  },
  {
    id: 'account',
    labelKey: 'settings.groups.account',
    sections: ['permissions', 'sync', 'backup', 'app', 'activity'],
  },
];

const CHARACTER_BOUND_SECTIONS: readonly SettingsSectionId[] = [
  'notifications',
  'corporation',
  'discord',
  'permissions',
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
  return SETTINGS_GROUPS.map((group) => ({
    ...group,
    sections: group.sections.filter(allowed),
  })).filter((group) => group.sections.length > 0);
}

const LABEL_KEYS = new Map<string, string>(SETTINGS_TABS.tabs.map((tab) => [tab.id, tab.labelKey]));

export const settingsSectionLabelKey = (id: string) => LABEL_KEYS.get(id) ?? id;
