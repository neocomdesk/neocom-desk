import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { test, type Page } from '@playwright/test';

const OUT = process.env.VIDEO_OUT ?? '.cache/t7699-shots';
const LANGS = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];
const MAIN = ['overview', 'skills', 'corp'];
const REST = [
  'characters',
  'assets',
  'mail',
  'calendar',
  'clones',
  'contacts',
  'mining/tax',
  'wallet/journal',
  'employment-history',
  'alerts',
  'communities',
  'fleets',
  'srp',
  'vetting',
];
const SIZES = [
  { name: 'desktop', width: 1440, height: 900, touch: false },
  { name: 'phone', width: 390, height: 844, touch: true },
  { name: 'narrow', width: 320, height: 700, touch: true },
  { name: 'laptop', width: 1024, height: 768, touch: false },
];

test.use({ deviceScaleFactor: 1 });

const problems: string[] = [];

async function shoot(
  page: Page,
  baseURL: string,
  lang: string,
  size: (typeof SIZES)[number],
  route: string
) {
  await page.goto(new URL(route, `${baseURL!.replace(/\/?$/, '/')}`).href);
  await page.getByRole('button', { name: /EVE/ }).first().waitFor();
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForFunction((code) => document.documentElement.lang === code, lang);
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  if (overflow > 0) problems.push(`${lang} ${size.name} ${route} overflow ${overflow}px`);
  const pitch = await page.getByRole('main').locator('section p').first().innerText();
  if (/your own data|Ihre eigenen Daten|自分のデータ/.test(pitch))
    problems.push(`${lang} ${size.name} ${route} shows the generic line`);
  const button = await page.getByRole('main').locator('section img').first().boundingBox();
  if (Math.round(button?.width ?? 0) !== 195)
    problems.push(`${lang} ${size.name} ${route} button width ${button?.width}`);
  const file = `${OUT}/${route.replace('/', '-')}-${lang}-${size.name}.png`;
  await page.screenshot({ path: file });
  return file;
}

async function sheet(page: Page, name: string, files: string[], columns: number, width: number) {
  const cells = files
    .map((file) => {
      const data = readFileSync(file).toString('base64');
      const label = file.split('/').pop()!.replace('.png', '');
      return `<figure><figcaption>${label}</figcaption><img src="data:image/png;base64,${data}"></figure>`;
    })
    .join('');
  await page.setViewportSize({ width, height: 800 });
  await page.setContent(
    `<style>body{margin:0;background:#666;font:14px sans-serif;display:grid;grid-template-columns:repeat(${columns},1fr);gap:8px;padding:8px}figure{margin:0;background:#fff}img{width:100%;display:block}</style>${cells}`
  );
  await page.screenshot({
    path: `${OUT}/sheet-${name}.jpg`,
    fullPage: true,
    quality: 80,
    type: 'jpeg',
  });
}

test('t7699 visitor pitch shots', async ({ browser, baseURL }) => {
  mkdirSync(OUT, { recursive: true });
  const taken: Record<string, string[]> = {};
  for (const lang of LANGS) {
    for (const size of SIZES) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch,
        colorScheme: 'dark',
      });
      await context.addInitScript((code) => localStorage.setItem('neocom.language', code), lang);
      const page = await context.newPage();
      const rest = (lang === 'de' || lang === 'ja') && size.name === 'phone' ? REST : [];
      for (const route of [...MAIN, ...rest]) {
        const file = await shoot(page, baseURL!, lang, size, route);
        const group = rest.includes(route) ? 'rest' : size.name;
        (taken[group] ??= []).push(file);
      }
      await context.close();
    }
  }
  const page = await browser.newPage();
  await sheet(page, 'desktop', taken.desktop, 3, 1800);
  await sheet(page, 'phone', taken.phone, 6, 1800);
  await sheet(page, 'narrow', taken.narrow, 6, 1800);
  await sheet(page, 'laptop', taken.laptop, 3, 1800);
  await sheet(page, 'rest', taken.rest, 7, 1800);
  writeFileSync(`${OUT}/problems.txt`, problems.join('\n') || 'no sideways overflow');
});
