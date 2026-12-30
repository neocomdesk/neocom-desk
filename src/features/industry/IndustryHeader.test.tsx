import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import { stubViewport } from '@/test/viewport';
import { IndustryHeader } from './IndustryHeader';
import type { IndustryTab } from './industryTabs';

vi.mock('./ActiveJobsPanel', () => ({
  ActiveJobsPanel: ({ opensOnPhone }: { opensOnPhone: boolean }) => (
    <p>{opensOnPhone ? 'jobs open' : 'jobs folded'}</p>
  ),
}));

let restore = () => {};
afterEach(() => restore());

function renderTab(activeTab: IndustryTab) {
  restore = stubViewport(PHONE_QUERY);
  render(
    <MemoryRouter>
      <IndustryHeader
        activeCharacterId={1}
        activeTab={activeTab}
        onTabChange={() => {}}
        blueprintsNeedsReauth={false}
      />
    </MemoryRouter>
  );
}

describe('IndustryHeader on a phone', () => {
  it('opens Jobs by itself on Build Plans', () => {
    renderTab('plans');
    expect(screen.getByText('jobs open')).toBeInTheDocument();
  });

  it.each(['logs', 'sourcing', 'opportunities'] as const)('keeps Jobs folded on %s', (tab) => {
    renderTab(tab);
    expect(screen.getByText('jobs folded')).toBeInTheDocument();
  });
});
