import { worldNow } from '../world/clock';
import { test, type CDPSession, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { overviewLayoutSetting } from '../../../../e2e/support/authSeed';
import { openWorld, DEFAULT_OVERVIEW, entityName } from '../world/world';
import { accessTokenFor, ALL_SCOPES, putRows } from '../world/seed';
import { perfAnswer, perfPilots, type PerfPilot } from '../scenes/perf/roster';
import { EXP_SECONDS } from '../../../../e2e/support/mockSso';
import { DAY_MS, MINUTE_MS } from '../../../../src/lib/age';

const SIZE = Number(process.env.PERF_SIZE ?? 50);
const MOBILE = process.env.PERF_PROFILE === 'mobile';
const LONG = process.env.PERF_LONG_NAMES === '1';
const REPEATS = Number(process.env.PERF_REPEATS ?? 3);
const OUT = process.env.VIDEO_OUT ?? '.cache/perf';
const LANG = process.env.PERF_LANG;
const LABEL = `${SIZE}-${MOBILE ? 'mobile' : 'desktop'}${LANG ? `-${LANG}` : ''}`;
mkdirSync(OUT, { recursive: true });

test.use({
  serviceWorkers: 'block',
  deviceScaleFactor: 1,
  viewport: MOBILE ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  isMobile: MOBILE,
  hasTouch: MOBILE,
  launchOptions: {
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'],
  },
});

const PAGES = [
  { name: 'overview', path: './overview' },
  { name: 'characters-cards', path: './characters', view: 'card' },
  { name: 'characters-table', path: './characters', view: 'table' },
  { name: 'assets', path: './assets' },
  { name: 'notification-settings', path: './settings/notifications' },
];

const pilots = perfPilots(SIZE, LONG);
const byId = new Map(pilots.map((pilot) => [pilot.id, pilot]));
const requests: string[] = [];
const failed = new Set<string>();

const reply = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  headers: {
    'access-control-allow-origin': '*',
    'x-pages': '1',
    expires: new Date(worldNow() + 600_000).toUTCString(),
  },
  body: JSON.stringify(body),
});

async function installPerfEsi(page: Page) {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    if (request.method() === 'POST' && /^\/(universe\/names|characters\/affiliation)/.test(path)) {
      const ids = request.postDataJSON() as number[];
      if (path.startsWith('/characters/affiliation'))
        return route.fulfill(
          reply(ids.map((id) => ({ character_id: id, corporation_id: 98000001 })))
        );
      return route.fulfill(
        reply(
          ids.map((id) => {
            const pilot = byId.get(id);
            return {
              id,
              ...(pilot ? { name: pilot.name, category: 'character' } : entityName(id)),
            };
          })
        )
      );
    }
    const match = /^\/characters\/(\d+)(?:\/(.*))?$/.exec(path);
    const pilot = match && byId.get(Number(match[1]));
    if (!pilot) return route.fallback();
    return route.fulfill(reply(perfAnswer(pilot, (match[2] ?? '').replace(/\/$/, ''))));
  });
}

async function seed(page: Page, roster: readonly PerfPilot[]) {
  await openWorld(page, './privacy.html', {
    visitor: true,
    warm: false,
    before: installPerfEsi,
  });
  const now = Date.now();
  await putRows(
    page,
    'characters',
    roster.map((pilot) => ({
      characterId: pilot.id,
      name: pilot.name,
      ownerHash: pilot.ownerHash,
      addedAt: now - (100 - pilot.index) * DAY_MS,
    }))
  );
  await putRows(
    page,
    'tokens',
    roster.map((pilot) => ({
      characterId: pilot.id,
      accessToken: accessTokenFor(pilot, ALL_SCOPES),
      refreshToken: `fake-refresh-${pilot.id}`,
      expiresAt: EXP_SECONDS * 1000,
      scopes: [...ALL_SCOPES],
    }))
  );
  await putRows(page, 'settings', [
    { key: 'activeCharacterId', value: roster[0].id },
    { key: 'sync.defaultCharacterFilter', value: 'all' },
    { key: 'characterFilterPicks', value: { overview: 'all', assets: 'all' } },
    overviewLayoutSetting(DEFAULT_OVERVIEW),
  ]);
}

const INIT = () => {
  const state = { longTasks: [] as number[], changedAt: 0, count: 0, rawChangedAt: 0, raw: 0 };
  Object.assign(window, { __perf: state });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) state.longTasks.push(entry.duration);
  }).observe({ type: 'longtask', buffered: true });
  setInterval(() => {
    const raw = document.getElementsByTagName('*').length;
    if (raw !== state.raw) {
      state.raw = raw;
      state.rawChangedAt = performance.now();
    }
    const count =
      document.body?.querySelectorAll('*:not([role="status"][class~="motion-safe:animate-pulse"])')
        .length ?? 0;
    if (count !== state.count) {
      state.count = count;
      state.changedAt = performance.now();
    }
  }, 100);
};

interface PerfState {
  longTasks: number[];
  changedAt: number;
  count: number;
  rawChangedAt: number;
}

const read = (page: Page) =>
  page.evaluate(() => (window as unknown as { __perf: PerfState }).__perf);

async function settled(page: Page, quietMs = 2_000, limitMs = 90_000): Promise<PerfState> {
  await page.waitForFunction(
    (quiet) => {
      const state = (window as unknown as { __perf?: PerfState }).__perf;
      return !!state && state.count > 100 && performance.now() - state.changedAt > quiet;
    },
    quietMs,
    { timeout: limitMs, polling: 200 }
  );
  return read(page);
}

async function heapMb(cdp: CDPSession) {
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  return Math.round(usedSize / 1_048_576);
}

async function interaction(page: Page, act: () => Promise<unknown>) {
  await page.evaluate(() => {
    (window as unknown as { __perf: PerfState }).__perf.longTasks.length = 0;
  });
  const start = Date.now();
  try {
    await act();
  } catch (error) {
    return { skipped: String(error).split('\n')[0] };
  }
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  );
  const ms = Date.now() - start;
  await page.waitForTimeout(500);
  const { longTasks } = await read(page);
  return { ms, longestTaskMs: Math.round(Math.max(0, ...longTasks)) };
}

const layout = (page: Page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    const clipped = [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => {
      const style = getComputedStyle(el);
      return (
        el.childElementCount === 0 &&
        (el.textContent ?? '').trim() !== '' &&
        el.clientWidth > 1 &&
        el.scrollWidth > el.clientWidth + 1 &&
        style.overflowX !== 'visible'
      );
    });
    return {
      sidewaysPx: root.scrollWidth - root.clientWidth,
      clipped: clipped.length,
      samples: clipped.slice(0, 4).map((el) => (el.textContent ?? '').trim().slice(0, 60)),
    };
  });

async function warm(page: Page) {
  await page.goto('./characters');
  await page
    .getByRole('button', { name: /refresh all/i })
    .first()
    .click();
  await settled(page, 4_000, 300_000);
  const unread = await page.getByText('Not read', { exact: true }).count();
  await page.goto('./assets');
  await settled(page, 4_000, 300_000);
  return unread;
}

test(`perf pages ${LABEL}`, async ({ page }) => {
  await page.addInitScript(INIT);
  page.on('requestfailed', (request) => failed.add(new URL(request.url()).host));
  await seed(page, pilots);
  const unread = await warm(page);
  const cdp = await page.context().newCDPSession(page);
  if (MOBILE) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const results: Record<string, unknown> = { unread };
  if (LANG) await page.evaluate((code) => localStorage.setItem('neocom.language', code), LANG);
  const measured = LANG ? PAGES.filter((entry) => /overview|characters/.test(entry.name)) : PAGES;
  for (const entry of measured) {
    if (entry.view)
      await putRows(page, 'settings', [{ key: 'charactersViewMode', value: entry.view }]);
    const runs = [];
    for (let run = 0; run < REPEATS; run += 1) {
      await page.goto(entry.path);
      const state = await settled(page);
      runs.push({
        usableMs: Math.round(state.changedAt),
        rawUsableMs: Math.round(state.rawChangedAt),
        longestTaskMs: Math.round(Math.max(0, ...state.longTasks)),
        nodes: state.count,
        heapMb: await heapMb(cdp),
      });
    }
    const namesShown = await page.evaluate(
      (names) => names.filter((name) => document.body.textContent?.includes(name)).length,
      pilots.map((pilot) => pilot.name)
    );
    await page.screenshot({ path: `${OUT}/${LABEL}-${entry.name}.png` });
    const scroll = await interaction(page, async () => {
      for (let step = 0; step < 10; step += 1) {
        await page.evaluate(() => window.scrollBy(0, 700));
        await page.waitForTimeout(50);
      }
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    const sort = await interaction(page, async () => {
      if (entry.name === 'assets') {
        await page.locator('main').getByRole('combobox').last().click({ timeout: 3_000 });
        await page.getByRole('option').nth(1).click({ timeout: 3_000 });
      } else await page.locator('main th button').first().click({ timeout: 3_000 });
    });
    const expand =
      entry.name === 'assets'
        ? await interaction(page, () =>
            page
              .locator('main')
              .getByText('Nourvukaiken 3 - Caldari')
              .first()
              .click({ timeout: 3_000, force: true })
          )
        : undefined;
    if (entry.name === 'assets') await page.screenshot({ path: `${OUT}/${LABEL}-assets-open.png` });
    const picker = await interaction(page, async () => {
      if (MOBILE)
        await page.getByRole('button', { name: 'More', exact: true }).click({ timeout: 3_000 });
      await page
        .getByRole('button', { name: 'Characters', exact: true })
        .first()
        .click({ timeout: 3_000 });
    });
    await page.screenshot({ path: `${OUT}/${LABEL}-${entry.name}-picker.png` });
    const switching = await interaction(page, () =>
      page
        .getByRole('dialog', { name: 'Characters' })
        .getByRole('button', { name: pilots[pilots.length - 1].name, exact: true })
        .click({ timeout: 3_000, position: { x: 4, y: 4 } })
    );
    results[entry.name] = {
      runs,
      namesShown,
      layout: await layout(page),
      scroll,
      sort,
      expand,
      picker,
      switching,
    };
    await putRows(page, 'settings', [{ key: 'activeCharacterId', value: pilots[0].id }]);
    writeFileSync(`${OUT}/${LABEL}.json`, JSON.stringify(results, null, 1));
  }
  writeFileSync(
    `${OUT}/${LABEL}.json`,
    JSON.stringify({ ...results, blockedHosts: [...failed] }, null, 1)
  );
});

const endpoint = (url: string) =>
  new URL(url).pathname.replace(/^\/(latest|dev|v\d+)\//, '/').replace(/\/\d+/g, '/{id}');

function tally(list: readonly string[]) {
  const counts: Record<string, number> = {};
  for (const item of list) counts[item] = (counts[item] ?? 0) + 1;
  return {
    total: list.length,
    byEndpoint: Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1])),
  };
}

async function quietRequests(page: Page) {
  let seen = -1;
  while (seen !== requests.length) {
    seen = requests.length;
    await page.waitForTimeout(1_500);
  }
}

test(`perf requests ${SIZE}`, async ({ page }) => {
  page.on('request', (request) => {
    if (request.url().startsWith('https://esi.evetech.net/') && request.method() !== 'OPTIONS')
      requests.push(endpoint(request.url()));
  });
  await seed(page, pilots);
  await page.clock.install();
  requests.length = 0;
  await page.goto('./overview');
  await quietRequests(page);
  const cold = tally(requests.splice(0));
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { get: () => true });
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(15_000);
  await quietRequests(page);
  const firstCheck = tally(requests.splice(0));
  const checks: number[] = [];
  const hour: string[] = [];
  for (let step = 0; step < 12; step += 1) {
    await page.clock.fastForward(5 * MINUTE_MS);
    await page.clock.runFor(1_000);
    await quietRequests(page);
    checks.push(requests.length);
    hour.push(...requests.splice(0));
  }
  writeFileSync(
    `${OUT}/requests-${SIZE}.json`,
    JSON.stringify({ cold, firstCheck, checks, hour: tally(hour) }, null, 1)
  );
});

const LANGUAGES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];

test(`perf languages ${LABEL}`, async ({ page }) => {
  await page.addInitScript(INIT);
  await seed(page, pilots);
  await warm(page);
  const results: Record<string, unknown> = {};
  for (const language of LANGUAGES) {
    await page.evaluate((code) => localStorage.setItem('neocom.language', code), language);
    for (const entry of PAGES) {
      if (entry.view)
        await putRows(page, 'settings', [{ key: 'charactersViewMode', value: entry.view }]);
      await page.goto(entry.path);
      await settled(page);
      results[`${language} ${entry.name}`] = await layout(page);
      await page.screenshot({ path: `${OUT}/${LABEL}-${language}-${entry.name}.png` });
    }
    writeFileSync(`${OUT}/languages-${LABEL}.json`, JSON.stringify(results, null, 1));
  }
});
