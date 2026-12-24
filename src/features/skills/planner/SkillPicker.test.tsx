import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import type { SkillType } from '@/sde/types';
import type { TrainedSkill } from '@/engine/types';
import { buildUnlockIndex } from '@/engine/skills/skillUnlocks';
import type { SkillCatalog } from '../skillMap';
import type { SkillLevels } from './planEditor/useSkillLevels';
import { SkillPicker } from './SkillPicker';

function skill(overrides: Partial<SkillType> & Pick<SkillType, 'typeID' | 'name'>): SkillType {
  return {
    description: '',
    groupID: 1,
    groupName: 'Spaceship Command',
    rank: 1,
    primaryAttr: 'perception',
    secondaryAttr: 'willpower',
    prereqs: [],
    ...overrides,
  };
}

const SKILLS: SkillType[] = [
  skill({ typeID: 1, name: 'Frigate', groupName: 'Spaceship Command' }),
  skill({ typeID: 2, name: 'Frigate Prefix Skill', groupName: 'Spaceship Command' }),
  skill({ typeID: 3, name: 'A Substring Frigate Skill', groupName: 'Spaceship Command' }),
  skill({ typeID: 4, name: 'Zzz Named Skill', groupName: 'Frigate' }),
];

const CATALOG: SkillCatalog = (() => {
  const engineSkills = new Map(
    SKILLS.map((s) => [
      s.typeID,
      {
        typeID: s.typeID,
        name: s.name,
        rank: s.rank,
        primary: s.primaryAttr,
        secondary: s.secondaryAttr,
        prereqs: s.prereqs.map((p) => ({ typeID: p.skillTypeID, level: p.level })),
      },
    ])
  );
  return {
    engineSkills,
    bySkillTypeID: new Map(SKILLS.map((s) => [s.typeID, s])),
    unlocksByTypeID: buildUnlockIndex(engineSkills),
  };
})();

const NO_TRAINED: ReadonlyMap<number, TrainedSkill> = new Map();

const DESCRIBED_SKILLS: SkillType[] = [
  skill({
    typeID: 11,
    name: 'Gunnery',
    description: 'Basic turret operation.',
    groupName: 'Gunnery',
  }),
  skill({
    typeID: 12,
    name: 'Spaceship Command',
    description: 'Improves turret tracking on all ships.',
    groupName: 'Spaceship Command',
  }),
  skill({
    typeID: 13,
    name: 'Mining',
    description: 'Extracts ore from asteroids.',
    groupName: 'Resource Processing',
  }),
];

function fakeLevels(overrides: Partial<SkillLevels> = {}): SkillLevels {
  const levels: SkillLevels = {
    trainedLevel: () => 0,
    trainingLevel: () => 0,
    plannedLevel: () => 0,
    higherLevels: (id) => {
      const top = Math.max(
        levels.trainedLevel(id),
        levels.trainingLevel(id),
        levels.plannedLevel(id)
      );
      return [1, 2, 3, 4, 5].filter((level) => level > top);
    },
    addedSeconds: () => 60,
    add: vi.fn(),
    preview: () => ({ addedSeconds: 0, totalSeconds: 0, secondsBySkill: new Map() }),
    ...overrides,
  };
  return levels;
}

async function searchFor(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(screen.getByRole('searchbox'), text);
  return screen.findAllByRole('listitem');
}

const level = (name: string, roman: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name} ${roman}, `) });

describe('SkillPicker', () => {
  it('shows nothing until a query is typed', () => {
    render(
      <SkillPicker
        skills={SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('distinguishes an empty query from a query with no matches (#408)', async () => {
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );
    expect(screen.queryByText(/no skills match/i)).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox'), 'zzzznomatch');

    expect(
      await screen.findByText(/no skills match "zzzznomatch"/i, { selector: 'p' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('ranks name matches exact > prefix > substring, with a group-name-only match last', async () => {
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );

    await user.type(screen.getByRole('searchbox'), 'frigate');

    const items = await screen.findAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Frigate'),
      expect.stringContaining('Frigate Prefix Skill'),
      expect.stringContaining('A Substring Frigate Skill'),
      expect.stringContaining('Zzz Named Skill'),
    ]);
  });

  it('still matches purely on groupName (no regression from the pre-rankedSearch OR-filter)', async () => {
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );

    await user.type(screen.getByRole('searchbox'), 'spaceship command');

    expect(await screen.findAllByRole('listitem')).toHaveLength(3);
  });

  it('adds the picked skill and level, and keeps the results open for the next pick', async () => {
    const levels = fakeLevels();
    const user = userEvent.setup();
    render(
      <SkillPicker skills={SKILLS} catalog={CATALOG} trainedSkills={NO_TRAINED} levels={levels} />
    );

    await searchFor(user, 'frigate');
    await user.click(level('Frigate', 'III'));

    expect(levels.add).toHaveBeenCalledWith(1, 3);
    expect(screen.getByRole('searchbox')).toHaveValue('frigate');
    expect(level('Frigate', 'III')).toHaveFocus();
    await waitFor(() =>
      expect(screen.getByTestId('pick-status')).toHaveTextContent('Added Frigate Level III')
    );
  });

  it('clears the search when Done is pressed', async () => {
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );

    await searchFor(user, 'frigate');
    await user.click(screen.getByRole('button', { name: 'Done' }));

    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('searchbox')).toHaveFocus();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('shows the pick confirmation visibly (not just to a screen reader) (#1704)', async () => {
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );

    await searchFor(user, 'frigate');
    await user.click(level('Frigate', 'III'));

    await waitFor(() => expect(screen.getByTestId('pick-status')).not.toHaveClass('sr-only'));
  });

  it('offers a jump-to-it link when the added row is off-screen, that scrolls it into view (#1704)', async () => {
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    render(
      <>
        <SkillPicker
          skills={SKILLS}
          catalog={CATALOG}
          trainedSkills={NO_TRAINED}
          levels={fakeLevels()}
        />
        <div id="plan-entry-1-3">
          <button type="button" aria-label="Reorder Frigate III" data-plan-handle="1-3" />
        </div>
      </>
    );
    const row = document.getElementById('plan-entry-1-3');
    if (!row) throw new Error('expected the stand-in plan row to exist');
    row.getBoundingClientRect = () =>
      ({ top: 5000, bottom: 5050, left: 0, right: 0, width: 0, height: 50 }) as DOMRect;
    row.scrollIntoView = scrollIntoView;

    await searchFor(user, 'frigate');
    await user.click(level('Frigate', 'III'));

    const jumpLink = await screen.findByRole('button', { name: /jump to it/i });
    await user.click(jumpLink);
    expect(scrollIntoView).toHaveBeenCalled();
    expect(within(row).getByRole('button', { name: /reorder/i })).toHaveFocus();
  });

  it('offers no jump-to-it link when the added row is already on-screen (#1704)', async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkillPicker
          skills={SKILLS}
          catalog={CATALOG}
          trainedSkills={NO_TRAINED}
          levels={fakeLevels()}
        />
        <div id="plan-entry-1-3" />
      </>
    );

    await searchFor(user, 'frigate');
    await user.click(level('Frigate', 'III'));

    await waitFor(() => expect(screen.getByTestId('pick-status')).not.toHaveClass('sr-only'));
    expect(screen.queryByRole('button', { name: /jump to it/i })).not.toBeInTheDocument();
  });

  it('matches description text, not just name', async () => {
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={DESCRIBED_SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );

    await user.type(screen.getByRole('searchbox'), 'tracking');

    const items = (await screen.findAllByRole('listitem')).map((li) => li.textContent);
    expect(items).toHaveLength(1);
    expect(items[0]).toContain('Spaceship Command');
  });

  it('ranks a name match above a description-only match', async () => {
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={DESCRIBED_SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );

    await user.type(screen.getByRole('searchbox'), 'turret');

    const items = (await screen.findAllByRole('listitem')).map((li) => li.textContent);
    expect(items[0]).toContain('Gunnery');
    expect(items[1]).toContain('Spaceship Command');
  });

  it('shows the first twenty matches, and the rest on request', async () => {
    const user = userEvent.setup();
    const common = Array.from({ length: 25 }, (_, i) =>
      skill({ typeID: 100 + i, name: `Common Skill ${String(i).padStart(2, '0')}` })
    );
    const engineSkills = new Map(
      common.map((s) => [
        s.typeID,
        {
          typeID: s.typeID,
          name: s.name,
          rank: 1,
          primary: s.primaryAttr,
          secondary: s.secondaryAttr,
          prereqs: [],
        },
      ])
    );
    render(
      <SkillPicker
        skills={common}
        catalog={{ ...CATALOG, engineSkills }}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );

    await searchFor(user, 'common');
    expect(screen.queryByText('Common Skill 24')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all 25' }));

    expect(screen.getByText('Common Skill 24')).toBeInTheDocument();
  });
});

describe('SkillPicker level states (#408)', () => {
  it('marks trained, training and planned levels, and only lets an open one be picked', async () => {
    const levels = fakeLevels({
      trainedLevel: () => 1,
      trainingLevel: () => 2,
      plannedLevel: () => 3,
    });
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={[SKILLS[0]]}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={levels}
      />
    );

    await searchFor(user, 'frigate');

    for (const [roman, state] of [
      ['I', 'Trained'],
      ['II', 'Training'],
      ['III', 'In plan'],
    ]) {
      expect(level('Frigate', roman)).toHaveAccessibleName(`Frigate ${roman}, ${state}`);
      expect(level('Frigate', roman)).toHaveAttribute('aria-disabled', 'true');
      await user.click(level('Frigate', roman));
    }
    expect(levels.add).not.toHaveBeenCalled();
    expect(level('Frigate', 'IV')).toHaveAccessibleName('Frigate IV, Not planned');
    expect(level('Frigate', 'IV')).not.toHaveAttribute('aria-disabled');
  });

  it('announces the match count and the no-match message in a status region', async () => {
    const user = userEvent.setup();
    render(
      <SkillPicker
        skills={SKILLS}
        catalog={CATALOG}
        trainedSkills={NO_TRAINED}
        levels={fakeLevels()}
      />
    );
    const input = screen.getByRole('searchbox');
    await user.type(input, 'frigate');
    await waitFor(() =>
      expect(
        screen.getAllByRole('status').some((el) => /\d+ skills? match/i.test(el.textContent ?? ''))
      ).toBe(true)
    );
    await user.clear(input);
    await user.type(input, 'zzzznomatch');
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('status')
          .some((el) => /no skills match "zzzznomatch"/i.test(el.textContent ?? ''))
      ).toBe(true)
    );
  });
});
