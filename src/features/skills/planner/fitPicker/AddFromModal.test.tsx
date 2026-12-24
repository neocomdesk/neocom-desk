import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { Fitting } from '@/engine/fittings/types';
import type { EngineSkill } from '@/engine/types';
import { AddFromModal } from './AddFromModal';
import type { PickerPlan } from './FitDetail';
import type { PickerFit } from './pickerChoices';

const fitting = {
  name: 'Ratter',
  shipTypeId: 100,
  modules: [],
  drones: [],
} as unknown as Fitting;

const fits: PickerFit[] = [
  { key: 'a', source: 'saved', name: 'Ratter', hull: 'Vexor', fitting, savedId: 'fit-1' },
];

vi.mock('./usePickerFits', () => ({ usePickerFits: () => ({ fits, loading: false }) }));
vi.mock('./loadPickerItems', () => ({
  loadPickerItems: async () => ({ items: [], typeName: () => undefined }),
}));
vi.mock('@/features/fittings/useMasteries', () => ({
  useMasteries: () => ({ status: 'loading' }),
}));
vi.mock('@/features/fittings/skillRequirements', () => ({
  loadRequirementsForTypes: async () => ({
    byType: new Map([[100, [{ skillTypeID: 1, level: 2 }]]]),
    unknownTypeIds: [],
  }),
}));

const skill: EngineSkill = {
  typeID: 1,
  name: 'Drones',
  rank: 1,
  primary: 'memory',
  secondary: 'perception',
  prereqs: [],
};

const plan: PickerPlan = {
  entries: [],
  engineSkills: new Map([[1, skill]]),
  trainedSkills: new Map(),
  nameFor: () => 'Drones',
  startDate: new Date('2026-01-01T00:00:00Z'),
  levels: {
    trainedLevel: () => 0,
    trainingLevel: () => 0,
    plannedLevel: () => 0,
    higherLevels: () => [],
    addedSeconds: () => 0,
    add: () => {},
    preview: () => ({ addedSeconds: 60, totalSeconds: 60, secondsBySkill: new Map([[1, 60]]) }),
  },
};

const open = (planned = 0, entries: PickerPlan['entries'] = []) => {
  const onAdd = vi.fn();
  render(
    <MemoryRouter>
      <AddFromModal
        characterId={1}
        plan={{ ...plan, entries, levels: { ...plan.levels, plannedLevel: () => planned } }}
        onClose={() => {}}
        onAdd={onAdd}
      />
    </MemoryRouter>
  );
  return onAdd;
};

describe('AddFromModal', () => {
  it('adds what the first fit needs and tracks it as a goal', async () => {
    const onAdd = open();
    await userEvent.click(await screen.findByRole('button', { name: 'Add to plan' }));
    expect(onAdd).toHaveBeenCalledWith(
      [
        { skillTypeID: 1, targetLevel: 1 },
        { skillTypeID: 1, targetLevel: 2 },
      ],
      { id: 'fit-1', name: 'Ratter', needed: [{ skillTypeID: 1, targetLevel: 2 }] }
    );
  });

  it('adds only the level picked, and offers no goal the pick would not reach', async () => {
    const onAdd = open();
    await userEvent.click(await screen.findByRole('button', { name: /^Drones I, / }));
    expect(screen.queryByRole('checkbox', { name: 'Track as goal' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Add to plan' }));
    expect(onAdd).toHaveBeenCalledWith([{ skillTypeID: 1, targetLevel: 1 }], undefined);
  });

  it('still offers the goal when the plan already holds a higher level', async () => {
    const onAdd = open(5, [{ skillTypeID: 1, targetLevel: 5 }]);
    await userEvent.click(await screen.findByRole('button', { name: 'Add to plan' }));
    expect(onAdd).toHaveBeenCalledWith([], expect.objectContaining({ id: 'fit-1' }));
  });
});
