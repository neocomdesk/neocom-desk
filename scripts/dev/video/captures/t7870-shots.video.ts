import { mkdirSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, MIRA } from '../world/cast';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? '.cache/t7870-shots';
const BEFORE = process.env.VIDEO_STAGE === 'before';
const LANG = process.env.VIDEO_LANG ?? 'en';
const EMPTY_TITLE: Record<string, string> = {
  en: 'No losses detected',
  de: 'Keine Verluste erkannt',
};
const SIZES = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
];
mkdirSync(OUT, { recursive: true });
test.setTimeout(240_000);

interface Setup {
  scenario: 'queue' | 'empty';
  source?: Record<string, unknown>;
  grant?: Record<string, unknown>;
  readMinutesAgo?: number | null;
}

const HELD = { characterId: ARDEN.id, characterName: ARDEN.name };
const OTHER = { characterId: MIRA.id, characterName: MIRA.name };
const STOPPED = {
  status: 'stopped',
  canManage: true,
  ...HELD,
  stoppedReason: 'role-lost',
};
const STATES: Record<string, Setup> = BEFORE
  ? { list: { scenario: 'queue' }, empty: { scenario: 'empty' } }
  : {
      off: { scenario: 'queue', source: { status: 'off', canManage: true } },
      'off-empty': { scenario: 'empty', source: { status: 'off', canManage: true } },
      'off-officer': { scenario: 'queue', source: { status: 'off', canManage: false } },
      'off-empty-officer': { scenario: 'empty', source: { status: 'off', canManage: false } },
      cancelled: {
        scenario: 'queue',
        source: { status: 'off', canManage: true },
        grant: { status: 'cancelled' },
      },
      failed: {
        scenario: 'queue',
        source: { status: 'off', canManage: true },
        grant: { status: 'failed', characterId: ARDEN.id, reason: 'wrong-scopes' },
      },
      on: { scenario: 'queue', source: { status: 'on', canManage: true, ...HELD } },
      'first-read': {
        scenario: 'queue',
        source: { status: 'on', canManage: true, ...HELD },
        readMinutesAgo: null,
      },
      late: {
        scenario: 'queue',
        source: { status: 'on', canManage: true, ...HELD, late: true },
        readMinutesAgo: 245,
      },
      'on-empty': { scenario: 'empty', source: { status: 'on', canManage: true, ...HELD } },
      'on-officer': { scenario: 'queue', source: { status: 'on', canManage: false, ...OTHER } },
      stopped: { scenario: 'queue', source: STOPPED },
      'stopped-officer': { scenario: 'queue', source: { ...STOPPED, ...OTHER, canManage: false } },
      mismatch: {
        scenario: 'queue',
        source: { status: 'off', canManage: true },
        grant: {
          status: 'mismatch',
          expectedCharacterId: ARDEN.id,
          authorizedCharacterId: MIRA.id,
          authorizedName: MIRA.name,
        },
      },
    };

async function show(page: Page, setup: Setup) {
  await page.goto('./overview');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.evaluate(async ({ scenario, source, grant, readMinutesAgo = 7 }) => {
    const [override, member, officer] = await Promise.all([
      import('/src/features/corp/srpBackendOverride.ts' as string),
      import('/src/storybook/srpFixture.ts' as string),
      import('/src/storybook/srpOfficerFixture.ts' as string),
    ]);
    const base = officer.createSrpOfficerFixture(scenario);
    override.setSrpBackendOverride(member.createSrpFixture('director', 'configured'));
    override.setSrpOfficerBackendOverride({
      ...base,
      detectedLosses: () => ({
        ...base.detectedLosses(),
        ...(source
          ? {
              killmailSource:
                source.status === 'on' && readMinutesAgo !== null
                  ? { ...source, lastReadAt: Date.now() - readMinutesAgo * 60_000 }
                  : source,
            }
          : {}),
      }),
    });
    history.pushState(
      { usr: grant ? { corpKillmailGrant: grant } : null, key: 'shot' },
      '',
      '/corp/srp/detected'
    );
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
  }, setup);
  await page
    .getByText(setup.scenario === 'queue' ? 'Joss Ferrin' : EMPTY_TITLE[LANG])
    .first()
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}

for (const { name, width, height } of SIZES) {
  test(`detected losses ${name}`, async ({ page }) => {
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await page.setViewportSize({ width, height });
    await hideSandboxNoise(page);
    await page.addInitScript((code) => localStorage.setItem('neocom.language', code), LANG);
    await openWorld(page, './overview', { warm: false });
    await page.route('**/universe/names**', async (route) => {
      const ids = route.request().postDataJSON() as number[];
      const names: Record<number, string> = {
        90000001: 'Varro Kestane',
        90000002: 'Lysa Kestane',
        90000003: 'Bex Hallow',
        90000004: 'Joss Ferrin',
      };
      const known = ids.filter((id) => names[id]);
      if (known.length === 0) return route.fallback();
      return route.fulfill({
        json: known.map((id) => ({ id, name: names[id], category: 'character' })),
      });
    });
    for (const [state, setup] of Object.entries(STATES)) {
      await show(page, setup);
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      if (wide > 0) console.log(`OVERFLOW ${state} ${name} ${wide}px`);
      await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
      if (state === 'off' || state === 'on') {
        await page
          .getByRole('button', {
            name: state === 'off' ? /^Turn on|einschalten$/ : /^Turn off|ausschalten$/,
          })
          .click();
        await page.getByRole('dialog').last().waitFor();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${OUT}/${state}-dialog-${name}.png`, scale: 'css' });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(500);
      }
      if (state === 'stopped') {
        await page.getByRole('button', { name: /^What disabling|^Was das Ausschalten/ }).click();
        await page.getByRole('dialog').last().waitFor();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${OUT}/${state}-dialog-${name}.png`, scale: 'css' });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(500);
      }
    }
  });
}
