import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { DocumentTitleTracker } from './DocumentTitleTracker';

describe('DocumentTitleTracker', () => {
  it('retitles the document when the route changes', async () => {
    render(
      <MemoryRouter initialEntries={['/overview']}>
        <DocumentTitleTracker />
        <Routes>
          <Route path="/overview" element={<Link to="/mail">to mail</Link>} />
          <Route path="/mail" element={<p>mail page</p>} />
        </Routes>
      </MemoryRouter>
    );
    expect(document.title).toBe('Overview — Neocom Desk');

    await userEvent.click(screen.getByRole('link', { name: 'to mail' }));

    await waitFor(() => expect(document.title).toBe('Mail — Neocom Desk'));
  });

  it('keeps the search title the page was served with, on that page only', async () => {
    document.title = 'EVE Online appraisal — Neocom Desk';
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = 'https://neocomdesk.com/market/appraisal';
    document.head.append(canonical);
    render(
      <MemoryRouter initialEntries={['/market/appraisal']}>
        <DocumentTitleTracker />
        <Routes>
          <Route path="/market/appraisal" element={<Link to="/mail">to mail</Link>} />
          <Route path="/mail" element={<p>mail page</p>} />
        </Routes>
      </MemoryRouter>
    );
    canonical.remove();
    expect(document.title).toBe('EVE Online appraisal — Neocom Desk');

    await userEvent.click(screen.getByRole('link', { name: 'to mail' }));

    await waitFor(() => expect(document.title).toBe('Mail — Neocom Desk'));
  });
});
