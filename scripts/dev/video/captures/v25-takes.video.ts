import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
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

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  if (ONLY && ONLY !== id) return;
  await placePointer(page, 1100, 560);
  const t = new Take(page, id, `${ROOT}/${id}`);
  await t.begin();
  try {
    await body(t);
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
    await t.mark('headline');
    await t.hold(1500);
    await t.glide(text('ISK/day now'), 'isk-now', 1400);
    await t.hold(3500);
    await t.glide(text('ISK/day with all of this done'), 'isk-after', 1400);
    await t.hold(4500);
  });

  await record(page, '02-groups', async (t) => {
    await t.glide(page.getByText(/^do now$/i).first(), 'do-now', 1200);
    await t.hold(4500);
    await t.glide(btn(/Tunttaras VII/), 'mira-row', 1200);
    await t.hold(4500);
    await t.glide(page.getByText(/^running$/i).first(), 'running', 1200);
    await t.hold(5000);
  });

  await record(page, '03-open-colony', async (t) => {
    await t.click(btn(/Nourvukaiken I Reactive/), 'open-row', 1200);
    await t.hold(5000);
    await t.mark('opened');
    await t.glide(text('Extractors'), 'extractors', 1200);
    await t.hold(4500);
    await t.glide(text('Factories'), 'factories', 1200);
    await t.hold(4500);
    await t.glide(text('Storage and load'), 'storage', 1200);
    await t.hold(4500);
    await t.click(btn(/Nourvukaiken I Reactive/), 'close-row', 1000);
    await t.hold(1500);
  });

  await record(page, '04-me-and-mira', async (t) => {
    await t.click(btn(/All characters/), 'picker', 1200);
    await t.hold(5000);
    await page.keyboard.press('Escape');
    await t.hold(800);
    await t.glide(btn(/Tunttaras I Reactive/), 'mira-colony', 1200);
    await t.hold(5000);
  });

  await record(page, '05-supply-run', async (t) => {
    const run = page.getByText(/supply run/i).first();
    await t.glide(run, 'supply-run', 1200);
    await t.hold(5000);
    await t.glide(page.getByText('Move 960 Water'), 'move', 1200);
    await t.hold(5500);
    await t.glide(btn(/Copy Multibuy/), 'multibuy', 1200);
    await t.hold(4500);
  });

  await page.goto(`${PLAN}`);
  await page.waitForTimeout(6000);

  await record(page, '06-improve', async (t) => {
    await t.mark('improve');
    await t.hold(4000);
    await t.glide(btn(/Tunttaras V /), 'rebuild-row', 1200);
    await t.click(btn(/Tunttaras V /), 'open-rebuild', 1000);
    await t.hold(6000);
    await t.glide(btn('Least hauling'), 'least-hauling', 1200);
    await t.click(btn('Least hauling'), 'toggle', 600);
    await t.hold(4500);
  });

  await page.goto(`${PI}?scope=all`);
  await page.waitForTimeout(6000);
  await record(page, '07-customs', async (t) => {
    await t.glide(page.getByText(/Assumed 10% customs/).first(), 'assumed', 1200);
    await t.hold(5000);
    await t.click(
      page.getByRole('link', { name: 'Set the rate on Plan' }).first(),
      'set-rate',
      1000
    );
    await t.hold(6000);
  });

  await page.goto(PLAN);
  await page.waitForTimeout(6000);
  await record(page, '08-best-to-build', async (t) => {
    await t.click(btn('Best to build'), 'tab', 1200);
    await t.hold(5000);
    await t.glide(text('Ice'), 'what-if', 1200);
    await t.click(page.getByText('Ice', { exact: true }).first(), 'what-if-ice', 800);
    await t.hold(6000);
    await t.glide(page.getByText('Nano-Factory').first(), 'bigger', 1200);
    await t.hold(5000);
  });

  await page.goto(`${PI}/plan?scope=all&goals=9832:200,44:100`);
  await page.waitForTimeout(6000);
  await record(page, '09-make-a-product', async (t) => {
    await t.click(btn('Make a product'), 'tab', 1200);
    await t.hold(5000);
    await t.glide(text('Heavy Metals'), 'missing', 1200);
    await t.hold(5000);
    await t.click(btn(/What if I add an Ice planet/i), 'whatif', 1000);
    await t.hold(6000);
  });

  await page.goto(`${PI}/map`);
  await page.waitForTimeout(6000);
  await record(page, '10-map', async (t) => {
    await t.mark('map');
    await t.hold(5000);
    await t.click(btn('Whole map'), 'whole', 1200);
    await t.hold(6000);
  });

  await page.goto(`${PI}?scope=all`);
  await page.waitForTimeout(6000);
  await record(page, '11-alert', async (t) => {
    await t.glide(btn('Alert me'), 'alert', 1200);
    await t.hold(6000);
  });
});
