import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { renderSkillsRoutes } from '@/test/skillsRoutes';
import { seedPlan, server } from '@/test/skillPlansPage';
import { scheduleSyncMock } from '@/test/skillPlansMocks';
import { VISITOR_OWNER_ID } from '@/lib/visitorOwner';

vi.mock('@/sync', async () => (await import('@/test/skillPlansMocks')).syncMock());
vi.mock('@/sde/loadSde', async () => (await import('@/test/skillPlansMocks')).loadSdeMock());

const characterRequests: string[] = [];

describe('Skill Plans for a visitor', () => {
  beforeEach(async () => {
    characterRequests.length = 0;
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/characters/')) characterRequests.push(request.url);
    });
    await db.characters.clear();
    await db.skillPlans.clear();
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
    scheduleSyncMock.mockClear();
  });

  it('creates a plan owned by the visitor without any character request', async () => {
    window.history.pushState({}, '', '/skills/plans');
    const tokenRead = vi.spyOn(db.tokens, 'get');
    renderSkillsRoutes();

    expect(await screen.findByText(/default attributes and no trained skills/)).toBeVisible();
    await userEvent.setup().click(screen.getByRole('button', { name: /new plan$/i }));

    await screen.findByText('Your entries');
    const plans = await db.skillPlans.toArray();
    expect(plans.map((p) => p.characterId)).toEqual([VISITOR_OWNER_ID]);
    expect(screen.queryByRole('button', { name: /^import/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/log in again/i)).not.toBeInTheDocument();
    expect(characterRequests).toEqual([]);
    expect(tokenRead).not.toHaveBeenCalled();
    tokenRead.mockRestore();
  });

  it('opens a stored visitor plan in the editor without any character request', async () => {
    await db.skillPlans.put(seedPlan({ characterId: VISITOR_OWNER_ID }));
    window.history.pushState({}, '', '/skills/plans/plan-1');
    const tokenRead = vi.spyOn(db.tokens, 'get');
    renderSkillsRoutes();

    await screen.findByText('Your entries');
    await waitFor(() => expect(screen.getByRole('button', { name: /log in/i })).toBeVisible());
    expect(characterRequests).toEqual([]);
    expect(tokenRead).not.toHaveBeenCalled();
    tokenRead.mockRestore();
  });

  it('keeps one adopted plan when a stale editor tab saves after login', async () => {
    await db.skillPlans.put(seedPlan({ characterId: VISITOR_OWNER_ID }));
    window.history.pushState({}, '', '/skills/plans/plan-1');
    renderSkillsRoutes();
    await screen.findByText('Your entries');

    await db.skillPlans.update('plan-1', { characterId: 42 });
    const user = userEvent.setup();
    const name = await screen.findByDisplayValue('Test plan').catch(() => null);
    if (name) {
      await user.clear(name);
      await user.type(name, 'Renamed{Enter}');
    } else {
      await user.click(
        screen.getByRole('button', { name: /actions.*test plan|test plan.*actions/i })
      );
      await user.click(await screen.findByRole('menuitem', { name: /rename/i }));
      const input = await screen.findByDisplayValue('Test plan');
      await user.clear(input);
      await user.type(input, 'Renamed{Enter}');
    }

    await waitFor(async () => expect((await db.skillPlans.get('plan-1'))?.name).toBe('Renamed'));
    expect((await db.skillPlans.toArray()).map((p) => p.characterId)).toEqual([42]);
  });
});
