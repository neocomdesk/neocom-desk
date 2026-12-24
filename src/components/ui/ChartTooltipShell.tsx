import type { ReactNode } from 'react';

/** @summary The box around a chart's hover readout. */
export function ChartTooltipShell({
  children,
  hidden = false,
}: {
  children: ReactNode;
  hidden?: boolean;
}) {
  return (
    <div
      aria-hidden={hidden || undefined}
      className="pointer-events-none rounded-xs border border-line bg-panel p-2 text-[0.6875rem] font-normal text-text-dim tabular-nums shadow-lg shadow-black/50"
    >
      {children}
    </div>
  );
}
