import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { worldNow } from '../world/clock';
import { bookAt, history, type BookOrder } from '../world/market';
import { REGIONS, STATIONS } from '../world/cast';
import { T } from '../world/catalog';
import { openWorld } from '../world/world';
import { HOUR_MS } from '../../../../src/lib/age';

test.setTimeout(120_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8041-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const STATES = {
  usual: { typeId: T.drake },
  signals: {
    typeId: T.tritanium,
    history: () => {
      const days = history(REGIONS.forge, T.tritanium);
      const last = days[days.length - 1];
      return [...days.slice(0, -1), { ...last, average: last.average * 1.31 }];
    },
    orders: () =>
      bookAt(STATIONS.jita, T.tritanium).map((order: BookOrder, index) => ({
        ...order,
        issued: new Date(worldNow() - (index % 5) * HOUR_MS).toISOString(),
      })),
  },
  thin: {
    typeId: T.drake,
    history: () => history(REGIONS.forge, T.drake).slice(-12),
  },
};

async function override(page: Page, segment: 'history' | 'orders', body: () => unknown) {
  await page.route(new RegExp(`/markets/${REGIONS.forge}/${segment}/?(\\?.*)?$`), (route) =>
    route.fulfill({ json: body() })
  );
}

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    for (const [name, state] of Object.entries(STATES)) {
      test(`${name} ${size}`, async ({ page }) => {
        await hideSandboxNoise(page);
        await openWorld(page, `./market/browser?type=${state.typeId}&hub=jita`, {
          before: async () => {
            if ('history' in state) await override(page, 'history', state.history);
            if ('orders' in state) await override(page, 'orders', state.orders);
          },
        });
        await page
          .getByRole('heading', { name: /sell orders/i })
          .first()
          .waitFor({ state: 'attached', timeout: 90_000 });
        await page.waitForTimeout(2500);
        await page.screenshot({ path: `${OUT}/${name}-${size}.png`, scale: 'css' });
      });
    }
  });
}
