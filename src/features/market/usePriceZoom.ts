import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useGesture } from '@use-gesture/react';
import { clamp } from '@/engine/math';
import { panDomain, zoomDomain, type PriceDomain } from '@/engine/market/priceHistoryZoom';

export const PRICE_PLOT_MARGIN_TOP = 8;
const WHEEL_SENSITIVITY = 0.0015;
const KEY_ZOOM_STEP = 1.25;
const KEY_PAN_SHARE = 0.1;

export function usePriceZoom(fit: PriceDomain, axisWidth: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<PriceDomain | null>(null);
  const domain = held ?? fit;

  const reset = () => setHeld(null);
  const zoomBy = (factor: number, anchor = 0.5) =>
    setHeld((current) => zoomDomain(current ?? fit, factor, anchor, fit));
  const panBy = (share: number) => setHeld((current) => panDomain(current ?? fit, share));

  const plot = () => {
    const rect = ref.current!.getBoundingClientRect();
    return {
      left: rect.left,
      top: rect.top + PRICE_PLOT_MARGIN_TOP,
      height: rect.height - PRICE_PLOT_MARGIN_TOP,
    };
  };
  const anchorAt = (clientY: number) => {
    const { top, height } = plot();
    return height > 0 ? clamp(1 - (clientY - top) / height, 0, 1) : 0.5;
  };
  const panPixels = (dy: number) => {
    const { height } = plot();
    if (height > 0 && dy !== 0) panBy(dy / height);
  };

  useGesture(
    {
      onDrag: ({ pinching, cancel, delta: [, dy], event }) => {
        if (pinching) return cancel();
        if ((event as PointerEvent).pointerType === 'touch') return;
        panPixels(dy);
      },
      onWheel: ({ event, last }) => {
        if (last) return;
        const wheel = event as WheelEvent;
        const overAxis = wheel.clientX - plot().left < axisWidth;
        if (!overAxis && !wheel.ctrlKey && !wheel.metaKey) return;
        wheel.preventDefault();
        zoomBy(Math.exp(wheel.deltaY * WHEEL_SENSITIVITY), anchorAt(wheel.clientY));
      },
      onPinch: ({ first, origin: [, y], offset: [scale], memo, event }) => {
        event.preventDefault();
        const last = (first ? { scale, y } : memo) as { scale: number; y: number };
        if (scale !== last.scale) zoomBy(last.scale / scale, anchorAt(y));
        panPixels(y - last.y);
        return { scale, y };
      },
    },
    {
      target: ref,
      eventOptions: { passive: false },
      drag: { filterTaps: true },
      pinch: { pinchOnWheel: false },
    }
  );

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const holdPage = (event: TouchEvent) => {
      if (event.touches.length > 1) event.preventDefault();
    };
    element.addEventListener('touchmove', holdPage, { passive: false });
    return () => element.removeEventListener('touchmove', holdPage);
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') zoomBy(1 / KEY_ZOOM_STEP);
    else if (event.key === '-') zoomBy(KEY_ZOOM_STEP);
    else if (event.key === 'ArrowUp') panBy(KEY_PAN_SHARE);
    else if (event.key === 'ArrowDown') panBy(-KEY_PAN_SHARE);
    else if (event.key === '0') reset();
    else return;
    event.preventDefault();
  };

  return {
    domain,
    zoomed: held !== null,
    reset,
    surface: {
      ref,
      onKeyDown,
      onDoubleClick: reset,
      onMouseDown: (event: MouseEvent) => event.preventDefault(),
    },
  };
}
