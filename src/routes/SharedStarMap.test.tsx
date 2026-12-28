import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SharedStarMap } from './SharedStarMap';

function Where() {
  const l = useLocation();
  return <p>{`${l.pathname}${l.search}`}</p>;
}

describe('SharedStarMap', () => {
  it('opens a map link on the Travel map with its state, without follow', () => {
    render(
      <MemoryRouter initialEntries={['/share/map?colorBy=sov&system=7&follow=9&embed=1']}>
        <Routes>
          <Route path="/share/map" element={<SharedStarMap />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('/travel/map?colorBy=sov&system=7&embed=1')).toBeInTheDocument();
  });
});
