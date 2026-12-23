import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { SkillPlans } from '@/routes/SkillPlans';
import { SkillPlanEditor } from '@/routes/SkillPlanEditor';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { renderSkillsRoutes } from '@/test/skillsRoutes';
import { seedPlan, server } from '@/test/skillPlansPage';
import { scheduleSyncMock } from '@/test/skillPlansMocks';
import { VISITOR_OWNER_ID } from '@/lib/visitorOwner';
import { stubViewport } from '@/test/viewport';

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
    expect(screen.getByRole('button', { name: /^import/i })).toBeVisible();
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

  it('turns a pasted plan into one plan under strict mode', async () => {
    window.history.pushState(
      { usr: { skillPlanImportText: 'Nonsense line' } },
      '',
      '/skills/plans'
    );
    render(
      <StrictMode>
        <BrowserRouter>
          <Routes>
            <Route path="/skills/plans" element={<SkillPlans />} />
            <Route path="/skills/plans/:planId" element={<SkillPlanEditor />} />
          </Routes>
        </BrowserRouter>
      </StrictMode>
    );

    expect(await screen.findByRole('dialog', { name: 'Import plan' })).toBeVisible();
    expect(await db.skillPlans.toArray()).toHaveLength(1);
    expect(window.history.state?.usr ?? null).toBeNull();
    expect(characterRequests).toEqual([]);
  });

  it('offers Certified Plans and text or file import, and cancel leaves no plan', async () => {
    window.history.pushState({}, '', '/skills/plans');
    renderSkillsRoutes();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'More ways to start a plan' }));
    expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual([
      'From a Certified Plan',
      'From text or file',
    ]);

    await user.click(screen.getByRole('menuitem', { name: 'From text or file' }));
    await screen.findByRole('dialog', { name: 'Import plan' });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(await db.skillPlans.count()).toBe(0);
    expect(characterRequests).toEqual([]);
  });

  it('closes the dialog after importing from the editor sidebar', async () => {
    await db.skillPlans.put(seedPlan({ characterId: VISITOR_OWNER_ID }));
    const restoreViewport = stubViewport(() => true);
    window.history.pushState({}, '', '/skills/plans/plan-1');
    renderSkillsRoutes();
    const user = userEvent.setup();

    await screen.findByText('Your entries');
    await user.click(await screen.findByRole('button', { name: 'More ways to start a plan' }));
    await user.click(await screen.findByRole('menuitem', { name: 'From text or file' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import plan' });
    await user.type(within(dialog).getByRole('textbox'), 'Gunnery V');
    await user.click(within(dialog).getByRole('button', { name: 'Import' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await db.skillPlans.count()).toBe(2);
    restoreViewport();
  });
});
