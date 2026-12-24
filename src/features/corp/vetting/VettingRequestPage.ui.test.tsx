import { afterEach, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { createVettingFixture } from '@/storybook/vettingFixture';
import { seedCharacter } from '@/test/seed';
import { setVettingBackendOverride } from './vettingBackend';
import { VettingRequestPage } from './VettingRequestPage';

const MEMBER = 2119876543;

afterEach(async () => {
  setVettingBackendOverride(null);
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  await db.characters.clear();
});

it('tells a member who declines that the corporation already withdrew the request', async () => {
  const fixture = createVettingFixture({ request: true });
  fixture.decline = async () => {
    throw Object.assign(new Error('x'), { details: { reason: 'request-withdrawn' } });
  };
  setVettingBackendOverride(fixture);
  await seedCharacter(MEMBER);
  useActiveCharacter.setState({ activeCharacterId: MEMBER, hydrated: true });
  render(
    <MemoryRouter>
      <VettingRequestPage login={null} onSignIn={() => undefined} />
    </MemoryRouter>
  );
  await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));
  const dialog = within(await screen.findByRole('dialog'));
  await userEvent.click(dialog.getByRole('button', { name: /Decline/ }));
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'The corporation withdrew this request.'
  );
});
