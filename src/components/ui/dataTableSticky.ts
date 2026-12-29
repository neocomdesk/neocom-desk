const STICKY_START_BASE = 'sticky left-0 z-10 max-md:border-r max-md:border-line';
const STICKY_START = `${STICKY_START_BASE} bg-bg`;
const STICKY_START_ON_PANEL = `${STICKY_START_BASE} bg-panel`;
const STICKY_START_ON_PANEL_2 = `${STICKY_START_BASE} bg-panel-2`;

export const PHONE_PINNED_EDGE_CLASS = 'shadow-[inset_-1px_0_0_var(--color-line)]';

export function stickyStartClass(column: { stickyStartOnPanel?: boolean | 'panel-2' }) {
  if (column.stickyStartOnPanel === 'panel-2') return STICKY_START_ON_PANEL_2;
  return column.stickyStartOnPanel ? STICKY_START_ON_PANEL : STICKY_START;
}
