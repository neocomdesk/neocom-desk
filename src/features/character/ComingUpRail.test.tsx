import { DAY_MS } from '@/lib/age';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { DEFAULT_TIME_FORMAT, useTimeFormat } from '@/lib/timeFormat';
import type { CharacterBoardItem } from '@/engine/character/board';
import { ComingUpRail } from './ComingUpRail';

const noop = () => {};
const base = {
  nowMs: Date.UTC(2026, 9, 9, 12),
  onClearDay: noop,
  onSelectEvent: noop,
  noKindsSelected: false,
};

describe('ComingUpRail status', () => {
  it('announces the scope and the empty state of a picked day', async () => {
    const { rerender } = render(<ComingUpRail {...base} items={[]} selectedDayMs={null} />);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Nothing coming up'));
    rerender(<ComingUpRail {...base} items={[]} selectedDayMs={base.nowMs} />);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Nothing due on this day')
    );
  });
});

describe('ComingUpRail moon chunks', () => {
  const chunk: CharacterBoardItem = {
    id: 'moonChunk:1:moon:5',
    sourceId: '1:moon:5',
    kind: 'moonPop',
    subject: 'Ainsan - Foil Finish Foundry',
    detail: 'arrival',
    deadlineMs: base.nowMs + 3_600_000,
    remainingMs: 3_600_000,
    response: null,
    important: false,
  };

  it('opens the Shared Pop of a shared moon', async () => {
    const onSelectSharedPop = vi.fn();
    render(
      <MemoryRouter>
        <ComingUpRail
          {...base}
          selectedDayMs={null}
          onSelectSharedPop={onSelectSharedPop}
          items={[{ ...chunk, detailId: 'pop-1', sharedBy: { id: 1, name: 'Tax', ticker: 'TAX' } }]}
        />
      </MemoryRouter>
    );
    await userEvent.click(await screen.findByRole('button', { name: /Foil Finish/ }));
    expect(onSelectSharedPop).toHaveBeenCalledWith('pop-1');
  });

  it('is not a button when the moon is not shared', async () => {
    render(
      <MemoryRouter>
        <ComingUpRail {...base} selectedDayMs={null} onSelectSharedPop={noop} items={[chunk]} />
      </MemoryRouter>
    );
    expect(await screen.findByText(/Foil Finish/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Foil Finish/ })).not.toBeInTheDocument();
  });
});

describe('ComingUpRail skyhook raids', () => {
  it('opens a skyhook raid row by its skyhook id, named by kind', async () => {
    const onSelectSkyhook = vi.fn();
    render(
      <MemoryRouter>
        <ComingUpRail
          {...base}
          selectedDayMs={null}
          onSelectSkyhook={onSelectSkyhook}
          items={[
            {
              id: 'skyhookRaid:5',
              sourceId: '5',
              kind: 'skyhookRaid',
              subject: 'X-7OMU IV',
              detail: 'upcoming',
              deadlineMs: base.nowMs + 2 * 3_600_000,
              remainingMs: 2 * 3_600_000,
              response: null,
              important: false,
            },
          ]}
        />
      </MemoryRouter>
    );
    const row = await screen.findByRole('button', { name: /X-7OMU IV/ });
    expect(row).toHaveTextContent('Skyhook raids');
    expect(row).toHaveTextContent('raid window opens');
    await userEvent.click(row);
    expect(onSelectSkyhook).toHaveBeenCalledWith(5);
  });
});

describe('ComingUpRail overdue-before-today items', () => {
  const extractor = (id: string, ageDays: number) => ({
    id: `planetExtraction:${id}`,
    sourceId: id,
    kind: 'planetExtraction' as const,
    subject: id,
    detail: '',
    deadlineMs: base.nowMs - ageDays * DAY_MS,
    remainingMs: -ageDays * DAY_MS,
    response: null,
    important: false,
  });
  afterEach(() => useTimeFormat.setState({ value: DEFAULT_TIME_FORMAT, hydrated: false }));
  const items = [extractor('Old A', 31), extractor('Old B', 1), extractor('Fresh', 1 / 24)];

  it('folds items overdue from before today into one summary row that expands', async () => {
    useTimeFormat.setState({ value: 'eve', hydrated: true });
    render(
      <MemoryRouter>
        <ComingUpRail {...base} selectedDayMs={null} items={items} />
      </MemoryRouter>
    );
    const summary = await screen.findByRole('button', { name: /oldest 31 days/i });
    expect(summary).toHaveAttribute('aria-expanded', 'false');
    expect(summary).toHaveTextContent('2');
    expect(screen.queryByText('Old A')).toBeNull();
    expect(screen.getByText('Fresh')).toBeInTheDocument();
    await userEvent.click(summary);
    expect(screen.getByText('Old A')).toBeInTheDocument();
    expect(screen.getByText('Old B')).toBeInTheDocument();
  });

  it('folds nothing on a picked day', async () => {
    render(
      <MemoryRouter>
        <ComingUpRail {...base} selectedDayMs={base.nowMs - 31 * DAY_MS} items={items} />
      </MemoryRouter>
    );
    expect(await screen.findByText('Old A')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /oldest/i })).toBeNull();
  });
});

describe('ComingUpRail due industry jobs today', () => {
  const row = (kind: 'industryJob' | 'skillTraining', id: string, minutes: number) => ({
    id: `${kind}:${id}`,
    sourceId: id,
    kind,
    subject: id,
    detail: '',
    deadlineMs: base.nowMs + minutes * 60_000,
    remainingMs: minutes * 60_000,
    response: null,
    important: false,
  });
  const dueJobs = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      ...row('industryJob', `Job ${i + 1}`, i - 30),
      characterName: `Pilot ${i + 1}`,
      characterId: i + 1,
    }));
  const show = (items: CharacterBoardItem[], selectedDayMs: number | null = null) =>
    render(
      <MemoryRouter>
        <ComingUpRail {...base} selectedDayMs={selectedDayMs} items={items} />
      </MemoryRouter>
    );
  const fold = () => screen.queryByRole('button', { name: /industry jobs · ready to deliver/i });
  beforeEach(() => useTimeFormat.setState({ value: 'eve', hydrated: true }));
  afterEach(() => useTimeFormat.setState({ value: DEFAULT_TIME_FORMAT, hydrated: false }));

  it('lists three due jobs one by one', () => {
    show(dueJobs(3));
    expect(fold()).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('folds four due jobs into one row that expands to the same linked rows', async () => {
    show(dueJobs(4));
    const summary = fold();
    expect(summary).toHaveAttribute('aria-expanded', 'false');
    expect(summary).toHaveTextContent(/4$/);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('heading', { name: /^Today/ })).toHaveTextContent(/4$/);
    await userEvent.click(summary!);
    expect(summary).toHaveAttribute('aria-expanded', 'true');
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(4);
    expect(links[0]).toHaveTextContent('Pilot 1');
    expect(links[3]).toHaveTextContent('Pilot 4');
  });

  it('folds nothing on a picked day', () => {
    show(dueJobs(4), base.nowMs);
    expect(fold()).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(4);
  });

  it('keeps other kinds and running jobs in view, and counts them all in the heading', () => {
    show([
      ...dueJobs(4),
      row('skillTraining', 'Gunnery V', 30),
      row('industryJob', 'Running job', 60),
    ]);
    expect(fold()).toHaveTextContent(/4$/);
    expect(screen.getByRole('heading', { name: /^Today/ })).toHaveTextContent(/6$/);
    expect(screen.queryByText('Job 1')).toBeNull();
    expect(screen.getByText('Gunnery V')).toBeInTheDocument();
    expect(screen.getByText('Running job')).toBeInTheDocument();
  });
});

describe('ComingUpRail owner naming', () => {
  const owned = {
    id: 'skillTraining:7:0',
    sourceId: '7:0',
    kind: 'skillTraining' as const,
    subject: 'Gunnery V',
    detail: 'training',
    deadlineMs: base.nowMs + 2 * 3_600_000,
    remainingMs: 2 * 3_600_000,
    response: null,
    important: false,
  };

  it('names the owning Character in the dim line, and only when the row has one', () => {
    const { rerender } = render(
      <MemoryRouter>
        <ComingUpRail
          {...base}
          selectedDayMs={null}
          items={[{ ...owned, characterName: 'Second Pilot', characterId: 7 }]}
        />
      </MemoryRouter>
    );
    expect(screen.getByText(/· Second Pilot$/)).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <ComingUpRail {...base} selectedDayMs={null} items={[owned]} />
      </MemoryRouter>
    );
    expect(screen.queryByText(/Second Pilot/)).not.toBeInTheDocument();
  });

  it('makes the owner the active Character when its row link is followed', async () => {
    const { useActiveCharacter } = await import('@/stores/activeCharacter');
    render(
      <MemoryRouter>
        <ComingUpRail
          {...base}
          selectedDayMs={null}
          items={[{ ...owned, characterName: 'Second Pilot', characterId: 7 }]}
        />
      </MemoryRouter>
    );
    await userEvent.setup().click(screen.getByRole('link'));
    await waitFor(() => expect(useActiveCharacter.getState().activeCharacterId).toBe(7));
  });
});

describe('ComingUpRail sharing header', () => {
  it('names the sharer on its own rows when another moon pop is not theirs', () => {
    const chunk: CharacterBoardItem = {
      id: 'moonPop:7',
      sourceId: '7',
      kind: 'moonPop',
      subject: 'Own Athanor',
      detail: 'arrival',
      deadlineMs: base.nowMs + 3_600_000,
      remainingMs: 3_600_000,
      response: null,
      important: false,
    };
    const shared = {
      ...chunk,
      id: 'moonPop:pop-1',
      subject: 'Shared Tatara',
      sharedBy: { id: 1, name: 'Tax', ticker: 'TAX' },
    };
    const rail = (items: CharacterBoardItem[]) => (
      <MemoryRouter>
        <ComingUpRail {...base} selectedDayMs={null} items={items} />
      </MemoryRouter>
    );
    const { rerender } = render(rail([shared]));
    expect(screen.getByText('Shared by Tax')).toBeInTheDocument();
    rerender(rail([shared, chunk]));
    expect(screen.queryByText('Shared by Tax')).toBeNull();
  });
});
