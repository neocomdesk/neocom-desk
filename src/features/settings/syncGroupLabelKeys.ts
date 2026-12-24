import type { SyncGroup } from '@/sync/syncChoice';

export const SYNC_GROUP_LABEL_KEYS: Readonly<Record<SyncGroup, string>> = {
  skillPlans: 'settings.sync.groups.skillPlans',
  buildPlans: 'settings.sync.groups.buildPlans',
  productionRuns: 'settings.sync.groups.productionRuns',
  quickbar: 'settings.sync.groups.quickbar',
  stationPins: 'settings.sync.groups.stationPins',
  piPicks: 'settings.sync.groups.piPicks',
  miningTax: 'settings.sync.groups.miningTax',
  fittings: 'settings.sync.groups.fittings',
  netWorthSnapshots: 'settings.sync.groups.netWorthSnapshots',
  characterAccelerators: 'settings.sync.groups.characterAccelerators',
  notificationFeed: 'settings.sync.groups.notificationFeed',
  settings: 'settings.sync.groups.settings',
};

export const SYNC_GROUP_ORDER = Object.keys(SYNC_GROUP_LABEL_KEYS) as SyncGroup[];
