import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { installEsiMock } from '../../../../e2e/support/mockEsi';
import { installSsoMock } from '../../../../e2e/support/mockSso';
import { openTanoo, TANOO_COLONIES } from '../../../../e2e/support/piTanoo';

const OUT = process.env.VIDEO_OUT ?? '.cache/pi-redesign-shots';
const ELECTROLYTES = 2390;
const OFFICE = 1090000000103;
const TANOO_V = 40000011;
const TANOO_VI = 40000008;
const GOALS = 'q=product&goals=9832:240,9848:30';

interface Shot {
  path: string;
  ready: RegExp;
  alts?: boolean;
  pricesDown?: boolean;
  planets?: 'none' | 'unread';
  office?: boolean;
  haulBetween?: boolean;
  twoMakers?: boolean;
  act?: (page: Page) => Promise<void>;
  hover?: (page: Page) => Promise<void>;
}

const press = (page: Page, name: RegExp) => page.getByRole('button', { name }).first().click();
const more = async (page: Page, planet: string) => {
  await press(page, new RegExp(`^${planet}\\b`));
  await press(page, new RegExp(`More actions for ${planet}$`));
};
const showAlts = async (page: Page) => {
  await press(page, /^This character$/);
  await page.getByRole('menuitemradio', { name: /^All characters/ }).click();
  await page.getByRole('button', { name: /^All characters · \d+$/ }).waitFor();
};
const showAltColonies = async (page: Page) => {
  await showAlts(page);
  await page.getByText('Orsa Tellemar').first().waitFor();
  await page.getByText(/^About \d+ minutes$/).waitFor();
};

const twoElectrolytesMakers = () => {
  const gas = TANOO_COLONIES.find((colony) => colony.planetId === TANOO_V)!;
  return TANOO_COLONIES.map((colony) =>
    colony.planetId === TANOO_VI ? { ...gas, planetId: TANOO_VI } : colony
  );
};
const openCustoms = async (page: Page) => {
  await page
    .getByTestId('pi-price-line')
    .getByRole('button', { name: /customs$/ })
    .click();
  await page.getByText('Planets to plan with').waitFor();
};

const SHOTS: Record<string, Shot> = {
  colonies: { path: 'colonies', ready: /ISK\/day/ },
  'colonies-row-open': {
    path: 'colonies',
    ready: /ISK\/day/,
    act: (page) => press(page, /^Tanoo I\b/),
  },
  'colonies-office': {
    path: 'colonies',
    ready: /ISK\/day/,
    office: true,
    act: (page) => press(page, /^Tanoo V\b/),
  },
  'colonies-menu': { path: 'colonies', ready: /ISK\/day/, act: (page) => more(page, 'Tanoo I') },
  'colonies-richness': {
    path: 'colonies',
    ready: /ISK\/day/,
    act: async (page) => {
      await more(page, 'Tanoo I');
      await page.getByRole('menuitem', { name: 'Set what is rich here' }).click();
    },
  },
  'colonies-scope-menu': {
    path: 'colonies',
    ready: /ISK\/day/,
    alts: true,
    act: (page) => press(page, /^This character$/),
  },
  'colonies-alts': { path: 'colonies', ready: /ISK\/day/, alts: true, act: showAltColonies },
  'colonies-customs': { path: 'colonies', ready: /ISK\/day/, act: openCustoms },
  'colonies-supply-two-sources': { path: 'colonies', ready: /ISK\/day/, twoMakers: true },
  'colonies-none': { path: 'colonies', ready: /No colonies yet/, planets: 'none' },
  'colonies-no-prices': { path: 'colonies', ready: /Swap an idle factory/, pricesDown: true },
  'colonies-not-read': { path: 'colonies', ready: /ESI didn't answer/, planets: 'unread' },
  'plan-improve': { path: 'plan?q=make-more', ready: /worth changing/ },
  'plan-improve-steps': {
    path: 'plan?q=make-more',
    ready: /worth changing/,
    act: async (page) => {
      await press(page, /^Tanoo VI\b/);
      for (const step of [0, 1, 2]) await page.getByRole('checkbox').nth(step).click();
    },
  },
  'plan-best-use': {
    path: 'plan?q=make-more',
    ready: /Best use of all your planets/,
    haulBetween: true,
    act: async (page) => {
      await press(page, /^Best use of all/);
      await page
        .getByRole('button', { name: /planets.*more|\+.*day/i })
        .last()
        .click();
    },
  },
  'plan-best-to-build': {
    path: 'plan?q=find-best',
    ready: /Bigger chains/,
    act: (page) => press(page, /^Biomass/),
  },
  'plan-show-me-how': {
    path: 'plan?q=find-best',
    ready: /Bigger chains/,
    act: async (page) => {
      await press(page, /^Viral Agent/);
      await press(page, /^Show me how/);
    },
  },
  'plan-add-planet': {
    path: 'plan?q=find-best',
    ready: /Bigger chains/,
    act: async (page) => {
      await press(page, /^Lava /);
      await page
        .getByText(/jumps?$/)
        .first()
        .waitFor();
    },
  },
  'plan-search-from': {
    path: 'plan?q=find-best',
    ready: /Bigger chains/,
    act: async (page) => {
      await press(page, /^Lava /);
      await page.getByRole('button', { name: /^Search from/ }).click();
    },
  },
  'plan-bigger-chain': {
    path: 'plan?q=find-best',
    ready: /Bigger chains/,
    act: (page) => press(page, /^Hermetic Membranes/),
  },
  'plan-make-product': { path: `plan?${GOALS}`, ready: /of 240/ },
  'plan-make-product-tables': {
    path: `plan?${GOALS}`,
    ready: /of 240/,
    act: async (page) => {
      await press(page, /^Hauling for/);
      await press(page, /^Everything Coolant/);
      await press(page, /^Planets and customs/);
    },
  },
  'plan-goal-warning': {
    path: `plan?${GOALS}`,
    ready: /of 240/,
    hover: (page) =>
      page
        .getByRole('img', { name: /short of your goal/ })
        .first()
        .hover(),
  },
  'plan-needs-not-possible': {
    path: 'plan?q=product&goals=9848:10',
    ready: /of 10 a day/,
    act: (page) => press(page, /^Everything Robotics/),
  },
  'plan-customs': { path: `plan?${GOALS}#customs`, ready: /Planets to plan with/ },
  'plan-add-product': {
    path: `plan?${GOALS}`,
    ready: /of 240/,
    act: (page) => press(page, /^Add a product/),
  },
  'plan-none': { path: 'plan?q=make-more', ready: /No colonies to plan/, planets: 'none' },
  'plan-no-prices': { path: 'plan?q=make-more', ready: /Prices unavailable/, pricesDown: true },
  'plan-improve-alts': {
    path: 'plan?q=make-more',
    ready: /worth changing/,
    alts: true,
    act: async (page) => {
      await showAlts(page);
      await press(page, /^Leave as they are/);
      await page.getByText('Orsa Tellemar').first().waitFor();
    },
  },
  'plan-best-use-alts': {
    path: 'plan?q=make-more',
    ready: /worth changing/,
    alts: true,
    haulBetween: true,
    act: async (page) => {
      await showAlts(page);
      await press(page, /^Best use of all/);
      await page
        .getByRole('button', { name: /planets.*more|\+.*day/i })
        .last()
        .click();
    },
  },
  'plan-best-to-build-alts': {
    path: 'plan?q=find-best',
    ready: /Bigger chains/,
    alts: true,
    act: async (page) => {
      await showAlts(page);
      await page
        .getByText(/9 of 9 planet slots used/)
        .first()
        .waitFor();
      await press(page, /^Biomass/);
    },
  },
  'plan-make-product-alts': {
    path: 'plan?q=product&goals=2327:120',
    ready: /of 120/,
    alts: true,
    act: async (page) => {
      await showAlts(page);
      await page
        .getByText(/Orsa Tellemar/)
        .first()
        .waitFor();
      await press(page, /^Everything Microfiber/);
      await press(page, /^Planets and customs/);
    },
  },
  'plan-customs-alts': {
    path: `plan?${GOALS}`,
    ready: /of 240/,
    alts: true,
    act: async (page) => {
      await showAlts(page);
      await openCustoms(page);
      await page.getByText('Orsa Tellemar').first().waitFor();
    },
  },
  'map-alts': {
    path: 'map?product=2327&goals=2327:120',
    ready: /a day short/,
    alts: true,
    act: async (page) => {
      await showAlts(page);
      await page
        .getByText(/Orsa Tellemar/)
        .first()
        .waitFor();
    },
  },
  map: { path: 'map?product=9832&goals=9832:240', ready: /a day short/ },
  'map-whole': {
    path: 'map?product=9832',
    ready: /60 min/,
    act: (page) => press(page, /^Whole map$/),
  },
  'map-whole-hover': {
    path: 'map?product=9832',
    ready: /60 min/,
    act: (page) => press(page, /^Whole map$/),
    hover: (page) => page.getByRole('button', { name: /^Robotics/ }).hover(),
  },
  'map-customs': { path: 'map?product=9832', ready: /60 min/, act: openCustoms },
  'map-none': { path: 'map?product=9832', ready: /60 min/, planets: 'none' },
};

async function mockElectrolytes(page: Page): Promise<void> {
  await page.route('https://esi.evetech.net/universe/names**', (route) =>
    route.fulfill({
      json: [{ id: ELECTROLYTES, name: 'Electrolytes', category: 'inventory_type' }],
    })
  );
  await page.route(`https://esi.evetech.net/universe/types/${ELECTROLYTES}**`, (route) =>
    route.fulfill({
      json: { type_id: ELECTROLYTES, name: 'Electrolytes', volume: 0.19, packaged_volume: 0.19 },
    })
  );
  await page.route(/\/characters\/\d+\/assets/, (route) =>
    route.fulfill({
      headers: { 'x-pages': '1' },
      json: [
        {
          item_id: 5,
          is_singleton: false,
          location_flag: 'Hangar',
          location_id: OFFICE,
          location_type: 'item',
          quantity: 5400,
          type_id: ELECTROLYTES,
        },
      ],
    })
  );
}

async function seed(page: Page, shot: Shot): Promise<void> {
  await page.evaluate(
    async ({ forgetPlanets, link, haulBetween }) => {
      const database = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(['settings', 'esiCache'], 'readwrite');
        const settings = tx.objectStore('settings');
        if (link) settings.put({ key: 'sync.customsOfficeLinks', value: link });
        if (haulBetween) {
          const saved = settings.get('piSettings');
          saved.onsuccess = () =>
            settings.put({
              key: 'piSettings',
              value: { ...saved.result?.value, haulBetweenPlanets: true },
            });
        }
        if (forgetPlanets) tx.objectStore('esiCache').clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      database.close();
    },
    {
      forgetPlanets: shot.planets !== undefined,
      link: shot.office ? { [OFFICE]: TANOO_V } : null,
      haulBetween: shot.haulBetween ?? false,
    }
  );
}

mkdirSync(OUT, { recursive: true });
test.describe.configure({ mode: 'parallel' });
test.use({ serviceWorkers: 'block' });

for (const [name, shot] of Object.entries(SHOTS)) {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    test(`${name}-${width}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      await page.route(/^https:\/\/(esi\.evetech\.net|login\.eveonline\.com)\//, (route) =>
        route.abort('failed')
      );
      await installSsoMock(page);
      await installEsiMock(page);
      await page.route('https://images.evetech.net/**', (route) => route.continue());
      await openTanoo(page, './planetary-industry/map', {
        alts: shot.alts,
        colonies: shot.twoMakers ? twoElectrolytesMakers() : undefined,
      });
      if (shot.pricesDown) {
        await page.route('https://market.fuzzwork.co.uk/**', (route) =>
          route.fulfill({ status: 503, body: '{}' })
        );
      }
      if (shot.planets) {
        await page.route(/\/characters\/\d+\/planets/, (route) =>
          shot.planets === 'none'
            ? route.fulfill({ json: [] })
            : route.fulfill({ status: 503, body: '{}' })
        );
      }
      if (shot.office) await mockElectrolytes(page);
      await seed(page, shot);
      await page.goto(`./planetary-industry/${shot.path}`);
      await page.getByText(shot.ready).first().waitFor({ timeout: 45_000 });
      await shot.act?.(page);
      await page.mouse.move(0, 0);
      await expect(page.getByText(/pricing/i)).toHaveCount(0, { timeout: 30_000 });
      const layered = await page.locator('[role=dialog], [role=menu]').count();
      if (!layered) {
        const full = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.setViewportSize({ width, height: Math.max(height, full) });
      }
      await shot.hover?.(page);
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
        false
      );
      await page.screenshot({ path: `${OUT}/${name}-${width}.png`, scale: 'css' });
    });
  }
}
