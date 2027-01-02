import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { starMapZoomBounds, targetCamera, toScreen } from '../../../../src/engine/starMap/camera';
import { buildStarMapModel } from '../../../../src/engine/starMap/model';
import { regionModel } from '../../../../src/engine/starMap/regionLayout';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8075-shots';
mkdirSync(OUT, { recursive: true });

const REGIONS = { placid: 10000048, 'sinq-laison': 10000032, 'scalding-pass': 10000008 };
const EXIT_SYSTEM = process.env.EXIT_SYSTEM ?? 'RQH-MY';
const BORDER_SYSTEM = 30003794;
const WARZONE: Record<number, number> = { 10000038: 500003, 10000036: 500003, 10000042: 500002 };
const baked = (file: string) => JSON.parse(readFileSync(`public/data/market/${file}`, 'utf8'));
const SYSTEMS: { id: number; name: string; security: number; regionId: number }[] =
  baked('systems.json');
const NEW_EDEN = buildStarMapModel(baked('starMap.json'), SYSTEMS, baked('jumps.json'));
const PLACID_VIEW = regionModel(NEW_EDEN, REGIONS.placid);
const FW_SYSTEMS = SYSTEMS.filter(
  (s) => WARZONE[s.regionId] && s.security > 0 && s.security < 0.45
).map((s) => ({
  solar_system_id: s.id,
  owner_faction_id: WARZONE[s.regionId],
  occupier_faction_id: WARZONE[s.regionId],
  contested: 'contested',
  victory_points: (s.id * 7919) % 75000,
  victory_points_threshold: 75000,
}));
const installWarzone = async (page: Page) => {
  await page.route(/\/fw\/systems/, (route) => route.fulfill({ json: FW_SYSTEMS }));
};
const exitPoint = async (page: Page, name: string) => {
  const map = page.getByRole('application');
  const box = (await map.boundingBox())!;
  const fit = (await page.getByRole('button', { name: 'Fit', exact: true }).boundingBox())!;
  const narrow = box.width < 768;
  const size = { width: box.width - 2, height: box.height - 2 };
  const cam = targetCamera(
    { kind: 'home', fitIds: null, homeId: null },
    {
      model: PLACID_VIEW,
      size,
      cover: { top: 0, left: 0, right: 0, bottom: narrow ? fit.height + 10 : 0 },
      bounds: starMapZoomBounds(PLACID_VIEW.size, size),
    }
  )!;
  const at = toScreen(
    cam,
    PLACID_VIEW.exits!.find((e) => e.name === name)!
  );
  return [box.x + 1 + at.x, box.y + 1 + at.y] as const;
};
const VIEWPORTS = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
};

for (const [suffix, size] of Object.entries(VIEWPORTS)) {
  const open = async (page: Page, path: string) => {
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    await openWorld(page, path, { warm: false, before: installWarzone });
    await page.getByRole('heading', { name: 'Travel' }).first().waitFor();
    await page.locator('[role="application"][data-zoom]').first().waitFor();
  };
  const shot = async (page: Page, name: string, settle = 2000) => {
    await page.waitForTimeout(settle);
    const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true });
    if (await dismiss.isVisible()) await dismiss.click();
    await page.screenshot({ path: `${OUT}/${name}-${suffix}.png`, scale: 'css' });
  };

  for (const [name, id] of Object.entries(REGIONS))
    test(`${name} (${suffix})`, async ({ page }) => {
      await open(page, `./travel/map?region=${id}`);
      await shot(page, name);
    });

  test(`border system (${suffix})`, async ({ page }) => {
    await open(page, `./travel/map?region=${REGIONS.placid}&system=${BORDER_SYSTEM}`);
    await shot(page, 'border-system');
  });

  test(`exit (${suffix})`, async ({ page }) => {
    await open(page, `./travel/map?region=${REGIONS.placid}`);
    await page.waitForTimeout(1500);
    const point = await exitPoint(page, EXIT_SYSTEM);
    if (suffix === 'desktop') {
      await page.mouse.move(...point);
      await shot(page, 'exit-hover', 400);
    }
    await page.mouse.click(...point);
    await page.waitForURL(/region=(?!10000048)/);
    await shot(page, 'exit-opened');
  });

  test(`full map zoomed in (${suffix})`, async ({ page }) => {
    await open(page, './travel/map');
    await shot(page, 'full-map');
    await page.getByRole('application').focus();
    for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await shot(page, 'full-map-panned');
  });

  test(`warzone (${suffix})`, async ({ page }) => {
    await open(page, './travel/faction-warfare');
    await page.locator('[role="application"]').first().scrollIntoViewIfNeeded();
    await shot(page, 'warzone', 4000);
  });
}
