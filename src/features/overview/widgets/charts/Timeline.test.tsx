import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { Timeline } from './Timeline';
import type { TimelineChartModel } from './types';

vi.mock('@/lib/useElementWidth', () => ({
  useElementWidth: () => [{ current: null }, 360] as const,
}));

const model: TimelineChartModel = {
  kind: 'timeline',
  axis: { from: 0, to: 100, now: 10 },
  nowLabel: 'Now',
  ticks: [],
  bands: [],
  bandLabel: 'Downtime',
  lanes: [
    {
      key: 'pops',
      label: 'Shared moon pops',
      detail: '2 ready',
      color: 'sharedMoonPop',
      rows: 2,
      marks: [
        { key: 'wide', atMs: 60, startMs: 0, label: 'Ichoriya - Athanor', row: 0 },
        { key: 'thin', atMs: 3, startMs: 0, label: 'Efa V - Athanor', row: 1 },
      ],
    },
  ],
  summary: 'Two pops.',
};

describe('Timeline in a narrow card', () => {
  it('puts the lane name and note on a line of its own above the bars', () => {
    const { container } = render(<Timeline model={model} />);
    expect(container.querySelector('[data-layout="stacked"]')).not.toBeNull();
    const lane = container.querySelector<HTMLElement>('[data-lane]');
    expect(lane?.textContent).toContain('Shared moon pops');
    expect(lane?.textContent).toContain(' · 2 ready');
    expect(lane?.style.height).toBe('3.75rem');
  });

  it('names a wide bar and leaves a sliver unnamed', () => {
    const { container } = render(<Timeline model={model} />);
    const bars = [...container.querySelectorAll('[data-mark="bar"]')].map((bar) => bar.textContent);
    expect(bars).toEqual(['Ichoriya - Athanor', '']);
  });
});

it('leaves a moment that opens a bar on its row unlabelled, the bar’s name carrying it', () => {
  const lane = model.lanes[0]!;
  const opened: TimelineChartModel = {
    ...model,
    lanes: [
      {
        ...lane,
        marks: [
          { key: 'arrives', atMs: 20, label: 'Chunk arrives', row: 0 },
          { key: 'minable', atMs: 90, startMs: 20, label: 'Minable', row: 0 },
          { key: 'later', atMs: 50, label: 'Chunk arrives', row: 1 },
        ],
      },
    ],
  };
  const { container } = render(<Timeline model={opened} />);
  const moments = [...container.querySelectorAll('[data-mark="moment"]')].map(
    (mark) => mark.textContent
  );
  expect(moments).toEqual(['', 'Chunk arrives']);
});

it('never stretches a short bar over the one that follows it on its row', () => {
  const lane = model.lanes[0]!;
  const queue: TimelineChartModel = {
    ...model,
    lanes: [
      {
        ...lane,
        marks: [
          { key: 'I', startMs: 10, atMs: 10.5, label: 'Ice Processing I', row: 0 },
          { key: 'II', startMs: 10.5, atMs: 60, label: 'Ice Processing II', row: 0 },
          { key: 'last', startMs: 60, atMs: 60.5, label: 'Ice Processing III', row: 0 },
        ],
      },
    ],
  };
  const { container } = render(<Timeline model={queue} />);
  const widths = [...container.querySelectorAll<HTMLElement>('[data-mark="bar"]')].map(
    (bar) => bar.style.width
  );
  expect(widths).toEqual(['0.5%', '49.5%', '2%']);
});

describe('Timeline tooltip', () => {
  const NOW = Date.UTC(2026, 11, 3, 14, 5);
  const HOUR = 3_600_000;
  const timed: TimelineChartModel = {
    ...model,
    axis: { from: NOW - 4 * HOUR, to: NOW + 20 * HOUR, now: NOW },
    lanes: [
      {
        key: 'jobs',
        label: 'Industry',
        detail: 'Pilot One',
        color: 's2',
        rows: 1,
        marks: [
          { key: 'job', atMs: NOW + 6 * HOUR, startMs: NOW - 2 * HOUR, label: 'Rifter', row: 0 },
          { key: 'fuel', atMs: NOW + 10 * HOUR, label: 'Fuel out', row: 0 },
        ],
      },
    ],
  };

  it('reads a bar on hover: exact start and end, duration, share done and time left', () => {
    const { container } = render(<Timeline model={timed} />);
    const bar = container.querySelector<HTMLElement>('[data-mark="bar"]')!;
    fireEvent.pointerEnter(bar, { pointerType: 'mouse' });
    const tip = document.body.querySelector<HTMLElement>('[data-chart-tip]')!;
    expect(tip.textContent).toContain('Rifter');
    expect(tip.textContent).toContain('Industry · Pilot One');
    expect(tip.textContent).toMatch(/StartThu, Dec 3, 2026, 12:05\sPM local/);
    expect(tip.textContent).toMatch(/EndThu, Dec 3, 2026, 8:05\sPM local/);
    expect(tip.textContent).toContain('Duration8h 0m');
    expect(tip.textContent).toContain('Done25%');
    expect(tip.textContent).toContain('Remaining6h 0m');
    fireEvent.pointerLeave(bar, { pointerType: 'mouse' });
    expect(document.body.querySelector('[data-chart-tip]')).toBeNull();
  });

  it('opens a diamond on a tap and closes it on a tap elsewhere', () => {
    const { container } = render(<Timeline model={timed} />);
    const diamond = container.querySelector<HTMLElement>('[data-mark="moment"]')!;
    fireEvent.pointerDown(diamond, { pointerType: 'touch' });
    const tip = document.body.querySelector<HTMLElement>('[data-chart-tip]')!;
    expect(tip.textContent).toMatch(/WhenFri, Dec 4, 2026, 12:05\sAM local/);
    expect(tip.textContent).toContain('In10h 0m');
    fireEvent.pointerDown(document.body, { pointerType: 'touch' });
    expect(document.body.querySelector('[data-chart-tip]')).toBeNull();
  });
});

it('names a moment only where its label fits before the next mark on its row', () => {
  const lane = model.lanes[0]!;
  const chunks = (gap: number): TimelineChartModel => ({
    ...model,
    lanes: [
      {
        ...lane,
        marks: [
          { key: 'first', atMs: 10, label: 'Home Sweet Home', row: 0 },
          { key: 'next', atMs: 10 + gap, label: 'Home Sweet Home', row: 0 },
        ],
      },
    ],
  });
  const label = (gap: number) =>
    render(<Timeline model={chunks(gap)} />).container.querySelector<HTMLElement>(
      '[data-mark="moment"] > span'
    );
  expect(label(5)).toBeNull();
  expect(label(20)?.style.maxWidth).toBe('min(9rem, 62px)');
});
