import { createLocalSetting } from '@/lib/useLocalSetting';

export const BATTLE_VIEW_KEY = 'travelBattleView';

export type BattleView = 'ship' | 'pilot';

export const useBattleView = createLocalSetting<BattleView>({
  key: BATTLE_VIEW_KEY,
  defaultValue: 'ship',
  parse: (raw) => (raw === 'ship' || raw === 'pilot' ? raw : null),
});
