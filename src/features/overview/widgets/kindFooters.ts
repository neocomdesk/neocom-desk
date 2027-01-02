import type { ComponentType } from 'react';
import type { WidgetKindId } from './kinds';
import { SkillFarmFooter } from './SkillFarmFooter';

export const KIND_FOOTERS: Partial<Record<WidgetKindId, ComponentType<{ characterId?: number }>>> =
  {
    sp: SkillFarmFooter,
  };
