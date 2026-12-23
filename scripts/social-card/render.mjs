import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SEARCH_PAGES, cardImagePath } from '../../workers/link-preview/searchPages.mjs';

const publicFile = (path) => fileURLToPath(new URL(`../../public${path}`, import.meta.url));
const cards = [
  { out: '/social/neocom-desk-card.jpg', query: '', quality: 90 },
  ...Object.entries(SEARCH_PAGES).map(([path, { headline, description }]) => ({
    out: cardImagePath(path),
    query: `?${new URLSearchParams({ lead: headline[0], accent: headline[1], line: description })}`,
    quality: 80,
  })),
];

mkdirSync(publicFile('/social/pages'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const { out, query, quality } of cards) {
  await page.goto(new URL(`./card.html${query}`, import.meta.url).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: publicFile(out), type: 'jpeg', quality });
  console.log(out);
}
await browser.close();
