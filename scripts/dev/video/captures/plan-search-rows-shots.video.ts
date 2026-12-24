import { test, type Page, type Route } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/plan-search-rows-shots';
mkdirSync(OUT, { recursive: true });

const CHARACTER_ID = 90000001;
const PLAN_ID = 'shots-plan';
const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, hasTouch: false },
  laptop: { viewport: { width: 1280, height: 800 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const SKILLS = JSON.parse(
  readFileSync(new URL('../../../../public/data/skills.json', import.meta.url), 'utf8')
) as { typeID: number; name: string; rank: number }[];
const SP_AT = [0, 250, 1415, 8000, 45255, 256000];

function id(name: string): number {
  const skill = SKILLS.find((s) => s.name === name);
  if (!skill) throw new Error(`no skill ${name}`);
  return skill.typeID;
}

const TRAINED: [string, number][] = [
  ['Spaceship Command', 5],
  ['Gallente Frigate', 4],
  ['Gallente Destroyer', 4],
  ['Gallente Cruiser', 5],
  ['Gallente Battlecruiser', 4],
  ['Gallente Battleship', 2],
  ['Gunnery', 5],
  ['Small Hybrid Turret', 4],
  ['Medium Hybrid Turret', 4],
  ['Drones', 3],
];

const PLAN: [string, number[]][] = [
  ['Gallente Battleship', [3, 4]],
  ['Large Hybrid Turret', [1, 2, 3]],
  ['Drones', [4, 5]],
  ['Drone Interfacing', [1, 2, 3]],
  ['Mechanics', [1, 2]],
];

async function lowSkills(page: Page): Promise<void> {
  const skills = TRAINED.map(([name, level]) => ({
    skill_id: id(name),
    trained_skill_level: level,
    active_skill_level: level,
    skillpoints_in_skill: SP_AT[level] * (SKILLS.find((s) => s.name === name)?.rank ?? 1),
  }));
  await page.route(new RegExp(`/characters/${CHARACTER_ID}/skills/?(\\?.*)?$`), (route: Route) =>
    route.fulfill({ json: { skills, total_sp: 9_000_000, unallocated_sp: 0 } })
  );
  await page.route(new RegExp(`/characters/${CHARACTER_ID}/skillqueue`), (route: Route) =>
    route.fulfill({ json: [] })
  );
}

async function shoot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(900);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  if (overflow > 0) console.log(`OVERFLOW ${name} ${overflow}px`);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

async function flow(page: Page, size: string): Promise<void> {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './skills/plans', { before: lowSkills, warm: false });
  await putRows(page, 'skillPlans', [
    {
      id: PLAN_ID,
      characterId: CHARACTER_ID,
      name: 'Megathron',
      entries: PLAN.flatMap(([name, levels]) =>
        levels.map((targetLevel) => ({ skillTypeID: id(name), targetLevel }))
      ),
      remapCount: 0,
      updatedAt: Date.now(),
    },
  ]);
  await page.goto(`./skills/plans/${PLAN_ID}`);
  const heading = page.getByRole('heading', { name: 'Your entries' });
  await heading.waitFor({ timeout: 90_000 });
  const toEntries = () => heading.evaluate((node) => node.scrollIntoView({ block: 'start' }));
  await toEntries();
  await shoot(page, `${size}-rows`);
  await page.getByRole('button', { name: /^Gallente Battleship III–IV levels/ }).click();
  await shoot(page, `${size}-rows-open`);
  await page.getByRole('button', { name: 'More actions for Drone Interfacing I–III' }).click();
  await shoot(page, `${size}-menu`);
  await page.keyboard.press('Escape');
  await page.getByPlaceholder('Search skills…').fill('Hybrid');
  await page.getByRole('button', { name: 'Done' }).waitFor();
  await toEntries();
  await shoot(page, `${size}-search`);
  await page.getByRole('button', { name: 'Large Hybrid Turret IV, Not planned' }).click();
  await shoot(page, `${size}-search-added`);
  await page
    .getByRole('button', { name: /^Large Hybrid Turret(?! [IV]+,)/ })
    .first()
    .click();
  await shoot(page, `${size}-search-open`);
}

for (const [size, options] of Object.entries(SIZES)) {
  test(`plan search and rows, ${size}`, async ({ browser }) => {
    const context = await browser.newContext({ ...options, colorScheme: 'dark' });
    await flow(await context.newPage(), size);
    await context.close();
  });
}
