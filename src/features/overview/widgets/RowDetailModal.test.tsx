import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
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

  it('copies what the row hands it, and says so', async () => {
    const written: string[] = [];
    configureClipboard(async (text) => void written.push(text));
    renderModal({ ...base, copy: { label: 'Copy it', text: async () => 'the link' } });

    await userEvent.click(screen.getByRole('button', { name: 'Copy it' }));

    expect(await screen.findByRole('button', { name: 'survey.start.copied' })).toBeInTheDocument();
    expect(written).toEqual(['the link']);
  });
});

afterEach(() => {
  configureClipboard(null);
});
