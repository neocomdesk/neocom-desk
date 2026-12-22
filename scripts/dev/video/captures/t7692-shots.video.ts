import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openV22, v22Ops } from '../scenes/v22-fleets/world';
import { putRows } from '../world/seed';
import { ARDEN } from '../world/cast';
import { SEEDED_OP } from '../../sandbox/fleetSeed';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7692-shots';
mkdirSync(OUT, { recursive: true });

const HOME = 60003832;
const EFT =
  '[Caracal, Caracal Missiles]\nDamage Control II\nBallistic Control System II\n\n1MN Afterburner II\nMedium Shield Extender II\n\nHeavy Missile Launcher II, Scourge Heavy Missile\nHeavy Missile Launcher II, Scourge Heavy Missile\nHeavy Missile Launcher II, Scourge Heavy Missile\nHeavy Missile Launcher II, Scourge Heavy Missile';

type State = 'ready' | 'notReady' | 'covered' | 'unknown';

async function assetsFor(page: Page, state: State) {
  const ids = await page.evaluate(async () => {
    const path = '/src/features/skills/typeCatalog.ts';
    const { loadItemNameMap } = await import(path);
    const map = await loadItemNameMap();
    const names = [
      'caracal',
      'damage control ii',
      'ballistic control system ii',
      '1mn afterburner ii',
      'medium shield extender ii',
      'heavy missile launcher ii',
      'scourge heavy missile',
    ];
    return names.map((n) => map.get(n).typeID as number);
  });
  const [hull, dc, bcs, ab, mse, launcher, missile] = ids as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  let next = 1_000_000;
  const row = (
    type_id: number,
    location_id: number,
    location_flag: string,
    quantity = 1,
    is_singleton = true
  ) => ({
    item_id: next++,
    type_id,
    quantity,
    location_id,
    location_type: location_id === HOME ? 'station' : 'item',
    location_flag,
    is_singleton,
  });
  const ship = row(hull, HOME, 'Hangar');
  const launchers = state === 'ready' ? 4 : 2;
  const rows = [
    ship,
    row(dc, ship.item_id, 'LoSlot0'),
    row(bcs, ship.item_id, 'LoSlot1'),
    row(ab, ship.item_id, 'MedSlot0'),
    row(mse, ship.item_id, 'MedSlot1'),
  ];
  for (let i = 0; i < launchers; i += 1) {
    rows.push(row(launcher, ship.item_id, `HiSlot${i}`));
    rows.push(row(missile, ship.item_id, `HiSlot${i}`, 40, false));
  }
  if (state === 'notReady') rows.push(row(launcher, ship.item_id, 'Cargo'));
  if (state === 'notReady') rows.push(row(launcher, HOME, 'Hangar', 1, false));
  if (state === 'covered') {
    rows.push(row(launcher, HOME, 'Hangar', 2, false));
    rows.push(row(missile, HOME, 'Hangar', 500, false));
  }
  return rows;
}

async function open(page: Page, state: State) {
  await hideSandboxNoise(page);
  await openV22(page, './fleets');
  const assets = state === 'unknown' ? null : await assetsFor(page, state);
  await page.route(
    new RegExp(`esi\\.evetech\\.net/(latest/)?characters/${ARDEN.id}/assets/?(\\?.*)?$`),
    (route) =>
      route.fulfill({
        status: assets ? 200 : 500,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
        body: JSON.stringify(assets ?? { error: 'down' }),
      })
  );
  const base = v22Ops().find((op) => op.id === SEEDED_OP.stratop) as Record<string, unknown> & {
    signUps: Record<string, unknown>[];
  };
  const others = base.signUps.filter((s) => s.characterId !== ARDEN.id).slice(0, 4);
  const skills = { missing: [], canFlyFitIds: [] };
  const mine = {
    characterId: ARDEN.id,
    name: 'Arden Kessil',
    role: 'dps',
    shipTypeId: 621,
    fitId: null,
    eft: EFT,
    skills,
    at: Date.parse('2026-12-20T10:00:00Z'),
    answer: 'coming',
  };
  const shaped = others.map((s, i) => ({
    ...s,
    answer: 'coming',
    skills: i === 3 ? null : skills,
    readiness:
      i === 0 ? { ready: true, assetsAt: 0 } : i === 1 ? { ready: false, assetsAt: 0 } : null,
  }));
  await putRows(page, 'fleetOps', [
    { ...base, characterId: ARDEN.id, bossId: ARDEN.id, signUps: [mine, ...shaped] },
  ]);
  await page.goto(`./fleets/${SEEDED_OP.stratop}?tab=signups`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
}

const SIZES = [
  ['desktop', 1440, 900],
  ['phone', 390, 844],
  ['narrow', 320, 700],
  ['laptop', 1024, 768],
] as const;

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

async function openList(page: Page) {
  await page
    .getByRole('button', { name: /Arden Kessil/ })
    .last()
    .click();
  await page.getByRole('menuitem', { name: 'Shopping list' }).click();
  await page.getByLabel('Station or structure').fill('Nourvukaiken 3');
  await page.getByRole('listbox', { name: 'Matching places' }).getByRole('option').first().click();
  await page.waitForTimeout(2000);
}

for (const [size, width, height] of SIZES) {
  for (const state of ['ready', 'notReady', 'covered', 'unknown'] as const) {
    test(`${state} ${size}`, async ({ page }) => {
      page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
      await page.setViewportSize({ width, height });
      await open(page, state);
      if (state === 'ready') {
        await shot(page, `${size}-signups-ready`);
        const info = page.getByRole('button', { name: 'About ship readiness' }).first();
        if (width < 600) await info.click();
        else await info.focus();
        await shot(page, `${size}-tooltip`);
        return;
      }
      await shot(page, `${size}-signups-${state}`);
      await openList(page);
      await shot(page, `${size}-list-${state}`);
    });
  }
}
