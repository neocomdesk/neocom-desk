import { mkdirSync, writeFileSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { openPersona, type Persona } from '../scenes/personas/world';

const OUT = process.env.VIDEO_OUT ?? '.cache/personas';
const LANGS = (process.env.AUDIT_LANGS ?? 'en').split(',');
const PERSONAS = (process.env.AUDIT_PERSONAS ?? 'visitor,new,veteran').split(',') as Persona[];
const WIDTHS = (process.env.AUDIT_WIDTHS ?? '1440,390').split(',').map(Number);
const ONLY = process.env.AUDIT_ONLY ? new RegExp(process.env.AUDIT_ONLY) : null;
const SHOOT = process.env.AUDIT_SHOTS !== '0';
mkdirSync(OUT, { recursive: true });
test.setTimeout(3_600_000);

const PATHS = [
  'overview',
  'clones',
  'employment-history',
  'srp',
  'alerts',
  'corp',
  'corp/members',
  'corp/members/roles',
  'corp/wallet',
  'corp/assets',
  'corp/structures',
  'corp/moons',
  'corp/srp',
  'corp/vetting',
  'skills',
  'skills/plans',
  'skills/plans/sp-0',
  'skills/trained',
  'skills/compare',
  'skills/certificates',
  'industry/plans',
  'industry/plans/plan-0',
  'industry/logs',
  'industry/sourcing',
  'industry/opportunities',
  'ships/fittings',
  'ships/tree',
  'ships/fittings/compare',
  'mining/tax',
  'mining/logs',
  'mining/survey',
  'planetary-industry/plan',
  'planetary-industry/map',
  'planetary-industry/colonies',
  'travel/route',
  'travel/map',
  'travel/pilot',
  'market/browser',
  'market/orders',
  'market/stock',
  'market/history',
  'market/appraisal',
  'market/hauling',
  'wallet/balance',
  'wallet/journal',
  'wallet/transactions',
  'wallet/lp-store',
  'assets/items',
  'assets/ships',
  'assets/move',
  'contracts/history',
  'contracts/search/items',
  'contracts/search/courier',
  'mail',
  'calendar',
  'fleets',
  'fleets/stats',
  'fleets/payouts',
  'contacts/character',
  'contacts/across',
  'contacts/standings',
  'communities',
  'help',
  'help/shortcuts',
  'help/videos',
  'help/faq',
  'help/support',
  'settings',
  'settings/display',
  'settings/notifications',
  'settings/industry',
  'settings/pi',
  'settings/market',
  'settings/miningTax',
  'settings/fleets',
  'settings/characters',
  'settings/corporation',
  'settings/discord',
  'settings/travel',
  'settings/permissions',
  'settings/app',
  'settings/device',
  'settings/dataAge',
  'settings/offline',
  'settings/activity',
  'characters',
  'login',
  'survey',
  'not-a-page',
];

async function settle(page: Page) {
  await page.waitForTimeout(700);
  let last = '';
  let calm = 0;
  for (let i = 0; i < 44 && calm < 4; i += 1) {
    const now = await page
      .evaluate(() => {
        const main = document.querySelector('main');
        if (!main || main.querySelector('.animate-spin, .animate-pulse, [aria-busy="true"]'))
          return '';
        return main.innerText.length > 40 ? main.innerText : '';
      })
      .catch(() => '');
    calm = now !== '' && now === last ? calm + 1 : 0;
    last = now;
    await page.waitForTimeout(350);
  }
}

for (const persona of PERSONAS)
  for (const width of WIDTHS)
    test(`${persona} ${width}`, async ({ browser, baseURL }) => {
      const height = width < 600 ? 844 : 900;
      const context = await browser.newContext({
        baseURL,
        viewport: { width, height },
        deviceScaleFactor: 1,
        hasTouch: width < 600,
        isMobile: width < 600,
        serviceWorkers: 'block',
        reducedMotion: 'reduce',
        colorScheme: 'dark',
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message.slice(0, 200)}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 200));
      });
      await openPersona(page, persona, LANGS[0]);
      const report: object[] = [];
      for (const language of LANGS) {
        await page.evaluate((code) => localStorage.setItem('neocom.language', code), language);
        for (const path of PATHS) {
          if (ONLY && !ONLY.test(path)) continue;
          errors.length = 0;
          await page.goto(`./${path}`, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
          await settle(page);
          const facts = await page
            .evaluate(() => {
              const visible = (el: Element) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              };
              const main = document.querySelector('main') ?? document.body;
              const clipped = [...main.querySelectorAll('*')]
                .filter((el) => {
                  if (!(el instanceof HTMLElement) || !visible(el) || el.children.length > 0)
                    return false;
                  const style = getComputedStyle(el);
                  return (
                    (style.overflowX === 'hidden' || style.overflowX === 'clip') &&
                    el.scrollWidth > el.clientWidth + 1 &&
                    el.clientWidth > 8
                  );
                })
                .map((el) => (el.textContent ?? '').trim().slice(0, 60));
              const small = [
                ...document.querySelectorAll('button,a[href],[role=button],[role=tab]'),
              ]
                .filter((el) => visible(el) && el.getBoundingClientRect().height < 24)
                .map((el) =>
                  (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)
                );
              const overflow = [...document.querySelectorAll('body *')]
                .filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && visible(el))
                .slice(0, 5)
                .map((el) => `${el.tagName}.${String((el as HTMLElement).className).slice(0, 60)}`);
              const text = (main as HTMLElement).innerText ?? '';
              return {
                url: location.pathname,
                title: document.title,
                pageHeight: document.documentElement.scrollHeight,
                mainHeight: main.scrollHeight,
                scrollX: document.documentElement.scrollWidth > innerWidth + 1,
                primaries: [...main.querySelectorAll('button,a')]
                  .filter(
                    (el) =>
                      visible(el) && /\bbg-accent\b/.test(String((el as HTMLElement).className))
                  )
                  .map((el) => (el.textContent ?? '').trim().slice(0, 30)),
                h1: [...document.querySelectorAll('h1')]
                  .filter(visible)
                  .map((h) => (h.textContent ?? '').trim()),
                buttons: [...main.querySelectorAll('button')].filter(visible).length,
                rawKeys:
                  text
                    .match(/\b[a-z][A-Za-z]+(\.[a-zA-Z]+){1,4}\b/g)
                    ?.filter((k) => !/\.(com|md|json|eve)/.test(k))
                    .slice(0, 8) ?? [],
                clipped: [...new Set(clipped)].slice(0, 20),
                small: [...new Set(small)].slice(0, 20),
                overflow,
                spinning: document.querySelector('main .animate-spin') !== null,
                words: text.split(/\s+/).length,
                text: text.slice(0, 4000),
              };
            })
            .catch((e: Error) => ({ failed: e.message }));
          const slug = `${persona}-${width}-${path.replace(/\//g, '_')}${language === 'en' ? '' : `-${language}`}`;
          if (SHOOT) {
            await page
              .screenshot({ path: `${OUT}/${slug}.jpg`, type: 'jpeg', quality: 72 })
              .catch(() => undefined);
          }
          if (
            SHOOT &&
            persona !== 'visitor' &&
            ((facts as { pageHeight?: number }).pageHeight ?? 0) > height + 200
          ) {
            await page
              .screenshot({
                path: `${OUT}/${slug}-full.jpg`,
                type: 'jpeg',
                quality: 60,
                fullPage: true,
                clip: {
                  x: 0,
                  y: 0,
                  width,
                  height: Math.min((facts as { pageHeight: number }).pageHeight, 3000),
                },
              })
              .catch(() => undefined);
          }
          report.push({ path, language, ...facts, errors: [...new Set(errors)].slice(0, 5) });
          writeFileSync(
            `${OUT}/report-${persona}-${width}-${LANGS.join('_')}.json`,
            JSON.stringify(report, null, 1)
          );
        }
      }
      await context.close();
    });
