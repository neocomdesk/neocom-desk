import { describe, it, expect, vi } from 'vitest';
import { stubViewport } from '@/test/viewport';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { EntryList } from './EntryList';
import { entryId } from './reorder';
import { DEFAULT_COLUMN_VISIBILITY } from './columnPreference';
import type { MergedRow } from './queueRows';
import type { PlanEntry, TrainedSkill } from '@/engine/types';
import { renderInRouter } from '@/test/render';

const entry = (skillTypeID: number, targetLevel = 1): PlanEntry => ({ skillTypeID, targetLevel });

function entryRow(skillTypeID: number, stepIndices: number[], levels?: number[]): MergedRow {
  const stepLevels = levels ?? stepIndices.map((_, i) => i + 1);
  const planEntry = entry(skillTypeID, stepLevels[stepLevels.length - 1] ?? 1);
  return {
    kind: 'entry',
    id: entryId(planEntry),
    entry: planEntry,
    seconds: 100 * stepIndices.length,
    cumulativeSeconds: 100 * (stepIndices[stepIndices.length - 1] ?? -1) + 100,
    steps: stepIndices.map((stepIndex, i) => ({
      skillTypeID,
      level: stepLevels[i],
      sp: 0,
      seconds: 100,
      cumulativeSeconds: 100 * stepIndex + 100,
    })),
    stepIndices,
  };
}

const nameFor = (id: number) => `Skill ${id}`;
const attributesFor = () => undefined;

const noop = () => {};

const defaultProps = {
  nameFor,
  attributesFor,
  trainedSkills: new Map<number, TrainedSkill>(),
  columns: DEFAULT_COLUMN_VISIBILITY,
  onReorder: noop,
  onRemove: noop,
  onStageSkillDetail: noop,
  removalBlockedReason: () => undefined,
  onRemoveMarker: noop,
  onEditMarker: noop,
  onSetPriority: noop,
  onPromotePrereq: noop,
  milestoneStatusFor: () => undefined,
  onAddMilestone: noop,
  onRenameMilestone: noop,
  onRemoveMilestone: noop,
};

function mockDesktop(matches: boolean): () => void {
  return stubViewport(() => matches);
}

describe('EntryList joined level rows', () => {
  for (const desktop of [false, true]) {
    const width = desktop ? 'desktop' : 'narrow';

    it(`joins neighbouring levels into one row that opens into each level (${width})`, async () => {
      const restore = mockDesktop(desktop);
      try {
        const user = userEvent.setup();
        renderInRouter(
          <EntryList
            rows={[entryRow(1, [0], [4]), entryRow(1, [1], [5])]}
            bandsAt={new Map()}
            {...defaultProps}
          />
        );
        expect(screen.getAllByRole('listitem')).toHaveLength(1);
        expect(screen.getByText('IV–V')).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: /^Reorder Skill 1/ })).toHaveLength(1);

        await user.click(screen.getByRole('button', { name: 'Skill 1 IV–V levels' }));

        expect(screen.getAllByRole('listitem')).toHaveLength(3);
        expect(screen.getAllByRole('button', { name: /^Reorder Skill 1/ })).toHaveLength(3);
        expect(screen.getByText('IV', { exact: true })).toBeInTheDocument();
        expect(screen.getByText('V', { exact: true })).toBeInTheDocument();
      } finally {
        restore();
      }
    });
  }

  it('removes every level of a joined row at once from its menu', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    renderInRouter(
      <EntryList
        rows={[entryRow(1, [0], [4]), entryRow(1, [1], [5])]}
        bandsAt={new Map()}
        {...defaultProps}
        onRemove={onRemove}
      />
    );

    await user.click(screen.getByRole('button', { name: /more actions/i }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove Skill 1 IV–V' }));

    await waitFor(() =>
      expect(onRemove).toHaveBeenCalledWith([
        { skillTypeID: 1, targetLevel: 4 },
        { skillTypeID: 1, targetLevel: 5 },
      ])
    );
  });

  it('offers the levels above what is planned, with the time each adds', async () => {
    const user = userEvent.setup();
    const add = vi.fn();
    renderInRouter(
      <EntryList
        rows={[entryRow(1, [0], [3])]}
        bandsAt={new Map()}
        {...defaultProps}
        levels={{
          trainedLevel: () => 0,
          trainingLevel: () => 0,
          plannedLevel: () => 3,
          higherLevels: () => [4, 5],
          addedSeconds: (_, level) => level * 3600,
          add,
          preview: () => ({ addedSeconds: 0, totalSeconds: 0, secondsBySkill: new Map() }),
        }}
      />
    );

    await user.click(screen.getByRole('button', { name: /more actions/i }));
    await user.click(screen.getByRole('menuitem', { name: /^V\s*\+5h/ }));

    expect(add).toHaveBeenCalledWith(1, 5);
  });

  it('opens from a press anywhere on the row, not only the caret', async () => {
    const user = userEvent.setup();
    renderInRouter(
      <EntryList
        rows={[entryRow(1, [0], [4]), entryRow(1, [1], [5])]}
        bandsAt={new Map()}
        {...defaultProps}
      />
    );

    await user.click(screen.getByText('IV–V'));

    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
});
