import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import '@/i18n';
import { PublicPasteListener } from './PublicPasteListener';

const { routePublicPaste } = vi.hoisted(() => ({ routePublicPaste: vi.fn() }));
vi.mock('./routePublicPaste', () => ({ routePublicPaste }));

function Where() {
  const l = useLocation();
  return <p data-testid="where">{`${l.pathname} ${JSON.stringify(l.state)}`}</p>;
}

afterEach(cleanup);

describe('PublicPasteListener', () => {
  it.each([
    ['appraisal', '/market/appraisal', 'appraiseText'],
    ['dscan', '/travel/pilot', 'pilotListText'],
    ['local', '/travel/pilot', 'pilotListText'],
  ])('opens a pasted %s on the app page', async (kind, path, key) => {
    routePublicPaste.mockResolvedValue({ kind, text: 'pasted' });
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<PublicPasteListener />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.paste(document.body, { clipboardData: { getData: () => 'pasted' } });
    expect(await screen.findByTestId('where')).toHaveTextContent(`${path} {"${key}":"pasted"}`);
  });
});
