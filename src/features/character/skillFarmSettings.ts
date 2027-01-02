import { DEFAULT_PLEX_PER_30_DAYS } from '@/engine/omegaCoverage';
import { DEFAULT_TRAINING_SLOT_PLEX } from '@/engine/skills/skillFarm';
import { createLocalSetting } from '@/lib/useLocalSetting';

const parsePlex = (raw: unknown): number | null =>
  typeof raw === 'number' && Number.isInteger(raw) && raw > 0 ? raw : null;

export const useSkillFarmOmegaPlex = createLocalSetting<number>({
  key: 'skillFarm.omegaPlex',
  defaultValue: DEFAULT_PLEX_PER_30_DAYS,
  parse: parsePlex,
});

export const useSkillFarmSlotPlex = createLocalSetting<number>({
  key: 'skillFarm.slotPlex',
  defaultValue: DEFAULT_TRAINING_SLOT_PLEX,
  parse: parsePlex,
});
