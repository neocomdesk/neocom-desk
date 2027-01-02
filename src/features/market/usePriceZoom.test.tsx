import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { usePriceZoom } from './usePriceZoom';

function Probe() {
  const zoom = usePriceZoom([100, 200], 80);
  return (
    <div {...zoom.surface} data-testid="pane" tabIndex={0}>
      {zoom.domain.map((v) => v.toFixed(2)).join(' ')}
    </div>
  );
}

describe('usePriceZoom', () => {
  afterEach(() => vi.useRealTimers());

  it('zooms once per wheel notch, not again when the wheel comes to rest', () => {
    vi.useFakeTimers();
    render(<Probe />);
    const pane = screen.getByTestId('pane');
    fireEvent.wheel(pane, { deltaY: 100, clientX: 10, ctrlKey: true });
    const after = pane.textContent;
    expect(after).not.toBe('100.00 200.00');
    act(() => vi.advanceTimersByTime(1000));
    expect(pane.textContent).toBe(after);
  });

  it('leaves the browser\u2019s own zoom keys alone', () => {
    render(<Probe />);
    const pane = screen.getByTestId('pane');
    expect(fireEvent.keyDown(pane, { key: '-', ctrlKey: true })).toBe(true);
    expect(pane.textContent).toBe('100.00 200.00');
  });
});
