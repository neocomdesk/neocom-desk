import { createSyncedSetting } from '@/lib/useSyncedSetting';
import { ENTITY_ACTION_IDS, type ActionChoice } from './entityActions';

export const SHIP_ACTION_SETTING_KEY = 'sync.paletteShipAction';
export const ITEM_ACTION_SETTING_KEY = 'sync.paletteItemAction';

export const SHIP_ACTION_CHOICES: readonly ActionChoice[] = ['auto', ...ENTITY_ACTION_IDS];
export const ITEM_ACTION_CHOICES: readonly ActionChoice[] = SHIP_ACTION_CHOICES.filter(
  (choice) => choice !== 'fit'
);

function choiceAmong(choices: readonly ActionChoice[]) {
  return (raw: unknown): ActionChoice | null => choices.find((choice) => choice === raw) ?? null;
}

export const useShipActionSetting = createSyncedSetting<ActionChoice>({
  key: SHIP_ACTION_SETTING_KEY,
  defaultValue: 'auto',
  parse: choiceAmong(SHIP_ACTION_CHOICES),
});

export const useItemActionSetting = createSyncedSetting<ActionChoice>({
  key: ITEM_ACTION_SETTING_KEY,
  defaultValue: 'auto',
  parse: choiceAmong(ITEM_ACTION_CHOICES),
});
