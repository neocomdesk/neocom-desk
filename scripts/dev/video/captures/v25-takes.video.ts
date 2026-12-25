import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openPiRemake } from '../scenes/v25-pi-remake/world';

test.setTimeout(3_000_000);
test.use({ viewport: { width: 1440, height: 960 } });
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v25';
const ONLY = process.env.V25_ONLY;
mkdirSync(ROOT, { recursive: true });

const PI = './planetary-industry';
const PLAN = `${PI}/plan?scope=all`;

const SCALE = JSON.parse(
  readFileSync(process.env.V25_SCALE ?? '/dev/null', 'utf8') || '{}'
) as Record<string, number>;

const record = async (page: Page, id: string, body: (t: Take, k: number) => Promise<void>) => {
  if (ONLY && ONLY !== id) return;
  await placePointer(page, 1100, 560);
  const t = new Take(page, id, `${ROOT}/${id}`);
  await t.begin();
  try {
    await body(t, SCALE[id] ?? 1);
  } catch (e) {
    await page.screenshot({ path: `${ROOT}/fail-${id}.png`, scale: 'css' }).catch(() => undefined);
    console.log('TAKEFAIL', id, (e as Error).message.slice(0, 200));
  }
  const r = await t.finish();
  console.log('TAKE', id, r ? `${r.seconds.toFixed(1)}s` : 'none');
};

test('V25 takes', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openPiRemake(page, `${PI}?scope=all`);
  await page.waitForTimeout(8000);
  const text = (s: string) => page.getByText(s, { exact: true }).first();
  const btn = (name: string | RegExp) => page.getByRole('button', { name }).first();

  await record(page, '01-tonight', async (t) => {
    const t0 = Date.now();
    const at = async (sec: number) => {
      const wait = sec * 1000 - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
    };
    await t.mark('headline');
    await at(0.3);
    await t.glide(page.getByText(/^running$/i).first(), 'running', 1400);
    await at(11);
    await t.glide(page.getByText(/^do now$/i).first(), 'do-now', 1400);
    await at(17.5);
    await t.glide(page.getByText(/colony needs you now/).first(), 'headline', 1400);
    await at(28);
    await t.glide(page.getByText(/About \d+ minutes/).first(), 'minutes', 1200);
    await at(31.4);
    await t.glide(text('ISK/day now'), 'isk-now', 1200);
    await at(34);
    await t.glide(text('ISK/day with all of this done'), 'isk-after', 1200);
    await at(37);
  });

  await record(page, '02-groups', async (t) => {
    const t0 = Date.now();
    const at = async (sec: number) => {
      const wait = sec * 1000 - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
    };
    await at(0.2);
    await t.glide(page.getByText(/^do now$/i).first(), 'do-now', 1000);
    await at(5.8);
    await t.glide(btn(/Nourvukaiken I Reactive/), 'stopped-row', 1200);
    await at(8.8);
    await t.glide(btn(/Tunttaras VII/), 'mira-row', 1200);
    await at(15.6);
    await t.glide(page.getByText(/^running$/i).first(), 'running', 1200);
    await at(21.8);
  });

  await record(page, '03-open-colony', async (t, k) => {
    await t.click(btn(/Nourvukaiken I Reactive/), 'open-row', 1200);
    await t.hold(5000 * k);
    await t.mark('opened');
    await t.glide(text('Extractors'), 'extractors', 1200);
    await t.hold(4500 * k);
    await t.glide(text('Factories'), 'factories', 1200);
    await t.hold(4500 * k);
    await t.glide(text('Storage and load'), 'storage', 1200);
    await t.hold(4500 * k);
    await t.click(btn(/Nourvukaiken I Reactive/), 'close-row', 1000);
    await t.hold(1500 * k);
  });

  await record(page, '04-me-and-mira', async (t, k) => {
    await t.click(btn(/All characters/), 'picker', 1200);
    await t.hold(5000 * k);
    await page.keyboard.press('Escape');
    await t.hold(800 * k);
    await t.glide(btn(/Tunttaras I Reactive/), 'mira-colony', 1200);
    await t.hold(5000 * k);
  });

  await record(page, '05-supply-run', async (t) => {
    const t0 = Date.now();
    const at = async (sec: number) => {
      const wait = sec * 1000 - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
    };
    await at(0.1);
    await t.glide(page.getByText(/supply run/i).first(), 'supply-run', 1200);
    await at(5.5);
    await t.glide(page.getByText('Move 960 Water'), 'move', 1200);
    await at(10.3);
    await t.glide(page.locator('select').first(), 'days', 1000);
    await at(12.3);
    await t.glide(btn(/Copy Multibuy/), 'multibuy', 1000);
    await at(16.2);
  });

  await page.goto(`${PLAN}`);
  await page.waitForTimeout(6000);

  await record(page, '06-improve', async (t, k) => {
    await t.mark('improve');
    await t.hold(4000 * k);
    await t.glide(btn(/Tunttaras V /), 'rebuild-row', 1200);
    await t.click(btn(/Tunttaras V /), 'open-rebuild', 1000);
    await t.hold(6000 * k);
    await t.glide(btn('Least hauling'), 'least-hauling', 1200);
    await t.click(btn('Least hauling'), 'toggle', 600);
    await t.hold(4500 * k);
  });

  await page.goto(`${PI}?scope=all`);
  await page.waitForTimeout(6000);
  await record(page, '07-customs', async (t) => {
    const t0 = Date.now();
    const at = async (sec: number) => {
      const wait = sec * 1000 - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
    };
    await at(0.3);
    await t.glide(btn('customs'), 'customs-link', 1400);
    await at(9.6);
    await t.click(btn('customs'), 'open-drawer', 600, 300);
    await at(13.6);
    const field = page.getByLabel('Customs for all of Ohbochi, percent');
    await t.click(field, 'ohbochi-rate', 1200, 300);
    await page.keyboard.press('Control+A');
    await at(16.4);
    await t.type('15', 'type-15');
    await at(23);
  });

  await page.goto(PLAN);
  await page.waitForTimeout(6000);
  await record(page, '08-best-to-build', async (t, k) => {
    await t.click(btn('Best to build'), 'tab', 1200);
    await t.hold(5000 * k);
    await t.glide(text('Ice'), 'what-if', 1200);
    await t.click(page.getByText('Ice', { exact: true }).first(), 'what-if-ice', 800);
    await t.hold(6000 * k);
    await t.glide(page.getByText('Nano-Factory').first(), 'bigger', 1200);
    await t.hold(5000 * k);
  });

  await page.goto(`${PI}/plan?scope=all&goals=9832:200,44:100`);
  await page.waitForTimeout(6000);
  await record(page, '09-make-a-product', async (t) => {
    const t0 = Date.now();
    const at = async (sec: number) => {
      const wait = sec * 1000 - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
    };
    await at(0.3);
    await t.click(btn('Make a product'), 'tab', 1200);
    await at(9);
    await t.glide(page.getByText('Possible after a rebuild').first(), 'coolant', 1200);
    await at(16.2);
    await t.glide(text('Heavy Metals'), 'missing', 1200);
    await at(21.8);
    await t.click(btn(/What if I add an Ice planet/i), 'whatif', 1000);
    await at(28.2);
    await t.click(page.getByText('Highsec only').first(), 'untick', 1000, 300);
    await at(36);
  });

  await page.goto(`${PI}/map`);
  await page.waitForTimeout(6000);
  await record(page, '10-map', async (t, k) => {
    await t.mark('map');
    await t.hold(5000 * k);
    await t.click(btn('Whole map'), 'whole', 1200);
    await t.hold(6000 * k);
  });

  await page.goto(`${PI}?scope=all`);
  await page.waitForTimeout(6000);
  await record(page, '11-alert', async (t) => {
    const t0 = Date.now();
    const at = async (sec: number) => {
      const wait = sec * 1000 - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
    };
    await at(0.3);
    await t.glide(btn(/Nourvukaiken I Reactive/), 'restart-row', 1400);
    await at(8.4);
    await t.glide(btn('Alert me'), 'alert', 1400);
    await at(20.4);
  });
});
