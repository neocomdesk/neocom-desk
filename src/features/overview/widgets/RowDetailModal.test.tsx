import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureClipboard } from '@/lib/clipboard';
import { RowDetailModal } from './RowDetailModal';
import type { RowDetailModel } from './data/types';

const openSurvey = { label: 'Open Survey', to: '/s/abc' };
const base: RowDetailModel = { title: 'Ainsan - Zak loves fifty', facts: [], link: openSurvey };

function renderModal(detail: RowDetailModel) {
  render(
    <MemoryRouter>
      <RowDetailModal detail={detail} onClose={() => {}} />
    </MemoryRouter>
  );
}

describe('RowDetailModal footer', () => {
  it('shows a lone link as a plain primary button with no menu', () => {
    renderModal(base);

    expect(screen.getByRole('link', { name: 'Open Survey' })).toHaveAttribute('href', '/s/abc');
    expect(screen.queryByRole('button', { name: 'More Survey options' })).not.toBeInTheDocument();
  });

  it('tucks the secondary link into the split button menu', async () => {
    renderModal({
      ...base,
      link: {
        ...openSurvey,
        more: { menuLabel: 'More Survey options', label: 'Start a new Survey', to: '/survey/new' },
      },
    });

    expect(screen.queryByRole('link', { name: 'Start a new Survey' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'More Survey options' }));

    expect(await screen.findByRole('menuitem', { name: 'Start a new Survey' })).toHaveAttribute(
      'href',
      '/survey/new'
    );
  });

  it('copies a short link to the start page, or the full one when none can be made', async () => {
    const written: string[] = [];
    configureClipboard(async (text) => void written.push(text));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'k7m2xq' })))
      .mockResolvedValueOnce(new Response('{}', { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    renderModal({ ...base, copyLinkPath: '/survey?rate=5&pop=1_2' });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'survey.start.copyLink' }));
    await user.click(await screen.findByRole('button', { name: 'survey.start.copied' }));

    await vi.waitFor(() => expect(written).toHaveLength(2));
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ rate: '5', pop: '1_2' });
    expect(written[0]).toMatch(/\/s\/k7m2xq$/);
    expect(written[1]).toMatch(/\/survey\?rate=5&pop=1_2$/);
  });
});

afterEach(() => {
  configureClipboard(null);
  vi.unstubAllGlobals();
});
