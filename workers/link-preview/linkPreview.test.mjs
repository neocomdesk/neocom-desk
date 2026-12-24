import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { handleRequest } from './linkPreview.mjs';
import { PAGE_PATTERNS, pageCard } from './pages.mjs';
import { SEARCH_PAGES, SITE, cardImagePath, sitemapXml } from './searchPages.mjs';
import { isVisitorPath } from '@/app/visitorMode';
import { tabbedPageFor } from '@/app/pageTabs';
import { tabFromPathname } from '@/lib/pageTabs';
import { LANGUAGES, homePath } from '@/i18n/languages';
import { documentTitleFor } from '@/app/documentTitle';
import { encodeFittingShare } from '@/engine/fittings/fittingShare';
import { encodeAppraisalList } from '@/engine/market/appraisalListCode';

const HTML = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const HOMES = LANGUAGES.map(({ code }) => ({ code, path: homePath(code) }));
const OP = '665032ab-73c6-45f3-9abf-03c49fd18b59';
const NOW = Date.parse('2026-12-21T12:00:00Z');
const BOT = 'Mozilla/5.0 (compatible; Discordbot/2.0)';

const page = (status = 404) =>
  new Response(HTML, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', etag: 'x' },
  });

function stub(routes, status = 404) {
  return vi.fn(async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.startsWith('https://neocomdesk.com')) return page(status);
    const hit = Object.entries(routes).find(([part]) => url.includes(part));
    if (!hit) return new Response('', { status: 404 });
    const body = typeof hit[1] === 'function' ? hit[1](url, init) : hit[1];
    return Response.json(body);
  });
}

const get = (path, fetchFn = stub({}), agent = BOT) =>
  handleRequest(
    new Request(`https://neocomdesk.com${path}`, { headers: { 'user-agent': agent } }),
    fetchFn,
    { now: NOW }
  );

const meta = (html, key) =>
  new RegExp(`(?:property|name)="${key}"\\s+content="([^"]*)"`)
    .exec(html)?.[1]
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

const names = (table) => (url, init) =>
  JSON.parse(init.body).map((id) => ({ id, name: table[id] ?? `Type ${id}` }));

describe('page cards', () => {
  it('covers every route the app titles', () => {
    const source = readFileSync(new URL('../../src/app/documentTitle.ts', import.meta.url), 'utf8');
    const patterns = [...source.matchAll(/^\s+'(\/[^']*)':/gm)].map((m) => m[1]);
    const skipped = new Set(['/', '/callback', '/error']);
    const missing = patterns.filter(
      (p) => !skipped.has(p) && !pageCard(p.replace(/\/\*$/, '/x').replace(/:[A-Za-z]+/g, '1'))
    );
    expect(patterns.length).toBeGreaterThan(50);
    expect(missing).toEqual([]);
    expect(documentTitleFor('/fleets', (key) => key)).toContain('nav.fleets');
  });

  it('gives a deep page its own card and a 200', async () => {
    const res = await get('/corp/srp/queue');
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(meta(html, 'og:title')).toBe('Ship replacement · Neocom Desk');
    expect(meta(html, 'twitter:card')).toBe('summary');
    expect(meta(html, 'og:image')).toContain('icon-192');
  });

  it('leaves the home page and unknown paths alone', async () => {
    for (const path of ['/', '/nothing-here']) {
      const res = await get(path);
      expect(res.status).toBe(404);
      expect(meta(await res.text(), 'og:title')).toContain('companion app');
    }
  });

  it('rewrites a host that already answers 200', async () => {
    const res = await get('/mail', stub({}, 200));
    expect(meta(await res.text(), 'og:title')).toBe('Mail · Neocom Desk');
  });

  it('never turns a missing app file into a page', async () => {
    const res = await get('/assets/ships-a1b2.js');
    expect(res.status).toBe(404);
  });

  it('passes errors, posts and files through and answers HEAD', async () => {
    expect((await get('/mail', stub({}, 503))).status).toBe(503);
    const send = (method, fetchFn = stub({})) =>
      handleRequest(new Request('https://neocomdesk.com/mail', { method }), fetchFn);
    expect((await send('POST')).status).toBe(404);
    expect((await send('HEAD')).status).toBe(200);
    const image = vi.fn(
      async () => new Response('x', { headers: { 'content-type': 'image/png' } })
    );
    expect(await (await send('GET', image)).text()).toBe('x');
  });

  it('keeps the prerendered map page', async () => {
    const res = await get('/share/map');
    expect(meta(await res.text(), 'og:title')).toContain('companion app');
  });

  it('routes every page to the Worker on both hosts', () => {
    const toml = readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8');
    const routes = [...toml.matchAll(/pattern = "([^"]+)"/g)].map((m) => m[1]);
    const matches = (url) =>
      routes.some((r) => (r.endsWith('*') ? url.startsWith(r.slice(0, -1)) : url === r));
    const missing = ['neocomdesk.com', 'dev.neocomdesk.com'].flatMap((host) =>
      PAGE_PATTERNS.map((p) => host + p.replace(/\/\*$/, '/x').replace(/:[A-Za-z]+/g, '1')).filter(
        (url) => !matches(url)
      )
    );
    expect(missing).toEqual([]);
  });

  it('reads no data for a person', async () => {
    const fetchFn = stub({});
    await get('/travel/pilot?pilot=90000001', fetchFn, 'Mozilla/5.0 Firefox');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('falls back to the page card when a source fails', async () => {
    const res = await get(`/fleets/${OP}`);
    expect(meta(await res.text(), 'og:title')).toBe('Fleet Op · Neocom Desk');
  });
});

describe('search pages', () => {
  const paths = Object.keys(SEARCH_PAGES);
  const canonical = (html) => /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1];

  it.each(paths)('%s opens without a login on a real tab, and has its card image', (path) => {
    const tabbed = tabbedPageFor(path);
    expect(isVisitorPath(path)).toBe(true);
    if (tabbed) expect(tabFromPathname(tabbed, path)).not.toBeNull();
    expect(pageCard(path)).not.toBeNull();
    expect(existsSync(new URL(`../../public${cardImagePath(path)}`, import.meta.url))).toBe(true);
  });

  it('gives each page its own title and description', () => {
    const pages = Object.values(SEARCH_PAGES);
    for (const key of ['title', 'description'])
      expect(new Set(pages.map((p) => p[key])).size).toBe(pages.length);
    expect(pages.filter((p) => p.title.length > 60 || p.description.length > 160)).toEqual([]);
  });

  it('serves a crawler the title, big image and canonical address', async () => {
    const html = await (
      await get('/market/appraisal?x=1', stub({}), 'Mozilla/5.0 (compatible; Googlebot/2.1)')
    ).text();
    expect(html).toContain(`<title>${SEARCH_PAGES['/market/appraisal'].title}`);
    expect(meta(html, 'twitter:card')).toBe('summary_large_image');
    expect(meta(html, 'og:image:width')).toBe('1200');
    expect(canonical(html)).toBe(`${SITE}/market/appraisal`);
  });

  it('leaves the canonical off a live card, so the link keeps its own preview', async () => {
    const fetchFn = stub({
      '/characters/affiliation': [{ corporation_id: 100 }],
      '/characters/90000001/': { name: 'Sample Pilot' },
      'universe/names': names({ 100: 'Sample Corp' }),
    });
    const html = await (await get('/travel/pilot?pilot=90000001', fetchFn)).text();
    expect(meta(html, 'og:title')).toContain('Sample Pilot');
    expect(canonical(html)).toBeUndefined();
  });

  it('points short addresses at the page they open', async () => {
    expect(canonical(await (await get('/market')).text())).toBe(`${SITE}/market/browser`);
    expect(canonical(await (await get('/login')).text())).toBe(`${SITE}/`);
    expect(canonical(await (await get('/mail')).text())).toBeUndefined();
  });

  it('lists every search page once in the sitemap', () => {
    const locs = [...sitemapXml(HOMES).matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    expect(new Set(locs).size).toBe(locs.length);
    expect(locs).toEqual(
      expect.arrayContaining([...HOMES.map((h) => h.path), ...paths].map((p) => SITE + p))
    );
  });
});

it('ties every language home to all the others in the sitemap', () => {
  const homes = sitemapXml(HOMES)
    .split('\n')
    .filter((line) => line.includes('hreflang'));
  expect(homes).toHaveLength(LANGUAGES.length);
  for (const line of homes) expect(line.match(/hreflang=/g)).toHaveLength(LANGUAGES.length + 1);
  expect(homes[0]).toContain('hreflang="ru" href="https://neocomdesk.com/ru/"');
});

describe('data cards', () => {
  it.each(['/battle', '/travel/battles'])(
    'names the system and time of a fight at %s',
    async (at) => {
      const fetchFn = stub({ 'universe/ids': { systems: [{ id: 30001363, name: 'Sobaseki' }] } });
      const html = await (await get(`${at}/sobaseki/2026-12-24-1651`, fetchFn)).text();
      expect(meta(html, 'og:title')).toBe('Battle in Sobaseki');
      expect(meta(html, 'og:description')).toBe(
        'Thu 24 Dec, 16:51 EVE\nWho fought, what they lost and the ISK total.'
      );
    }
  );

  it.each([
    ['a system that does not exist', '/battle/Free_ISK/2026-12-24-1651'],
    ['a broken time', '/travel/battles/Sobaseki/2026-13-99-9999'],
  ])('keeps the plain battle card for %s', async (_, path) => {
    const html = await (await get(path, stub({ 'universe/ids': {} }))).text();
    expect(meta(html, 'og:title')).toBe('Battle report \u00b7 Neocom Desk');
  });

  it('gives the Battles tab its own card', async () => {
    const html = await (await get('/travel/battles')).text();
    expect(meta(html, 'og:title')).toBe('Battle reports \u00b7 Neocom Desk');
  });

  it('describes a fleet op open to the link', async () => {
    const fetchFn = stub({
      fleetCall: {
        result: {
          name: 'Saturday "Roam"',
          type: 'combat',
          startsAt: Date.parse('2026-12-26T19:00:00Z'),
          formUp: 'Amarr',
          creatorName: 'Sample FC',
          fits: [{ shipTypeId: 621 }],
          reimbursement: {},
        },
      },
      'universe/names': names({ 621: 'Caracal' }),
    });
    const html = await (await get(`/fleets/${OP}`, fetchFn)).text();
    expect(meta(html, 'og:title')).toBe('Saturday "Roam" · Fleet Op');
    expect(meta(html, 'og:description')).toBe(
      'Combat · Sat 26 Dec, 19:00 EVE\nForm up: Amarr\nFC: Sample FC\nFits: Caracal\nSRP offered'
    );
    expect(meta(html, 'og:image')).toContain('/types/621/render');
  });

  const listed = (i) => ({
    killmail_id: i + 1,
    killmail_time: '2026-12-01T00:00:00Z',
    zkb: { hash: 'h' },
  });
  const pilot = (kills) =>
    stub({
      '/characters/affiliation': [{ corporation_id: 100 }],
      '/characters/90000001/': { name: 'Sample Pilot', security_status: -2.14 },
      '/stats/characterID': { shipsDestroyed: 400, shipsLost: 50, dangerRatio: 80 },
      '/kills/characterID': Array.from({ length: kills }, (_, i) => listed(i)),
      '/losses/characterID': [],
      'universe/names': names({ 100: 'Sample Corp' }),
    });

  it('leads a pilot card with the threat level', async () => {
    const html = await (await get('/travel/pilot?pilot=90000001', pilot(12))).text();
    expect(meta(html, 'og:description')).toContain('Threat: Dangerous · 12 kills in 90 days');
    expect(meta(html, 'og:description')).toContain('Security status -2.1');
    expect(meta(html, 'theme-color')).toBe('#f0454b');
  });

  it('never guesses a threat level when zKillboard is down', async () => {
    const fetchFn = stub({
      '/characters/affiliation': [{ corporation_id: 100 }],
      '/characters/90000001/': { name: 'Sample Pilot' },
      'universe/names': names({ 100: 'Sample Corp' }),
    });
    const html = await (await get('/travel/pilot?pilot=90000001', fetchFn)).text();
    expect(meta(html, 'og:title')).toBe('Sample Pilot · pilot lookup');
    expect(meta(html, 'og:description')).not.toContain('Threat');
  });

  it('caches a pilot without a verdict only briefly', async () => {
    const ages = [];
    const cache = {
      match: async () => undefined,
      put: async (_, res) => ages.push(res.headers.get('cache-control')),
    };
    const run = (fetchFn) =>
      handleRequest(
        new Request('https://neocomdesk.com/travel/pilot?pilot=90000001', {
          headers: { 'user-agent': BOT },
        }),
        fetchFn,
        { cache, now: NOW }
      );
    await run(pilot(12));
    await run(
      stub({
        '/characters/affiliation': [{ corporation_id: 100 }],
        '/characters/90000001/': { name: 'Sample Pilot' },
        'universe/names': names({}),
      })
    );
    expect(ages).toEqual(['max-age=86400', 'max-age=300']);
  });

  it('reads the fit link the app copies', async () => {
    const encoded = await encodeFittingShare({
      hullTypeId: 621,
      modules: { high: [], mid: [], low: [], rig: [], subsystem: [] },
      drones: [],
      fighters: [],
      cargo: [],
    });
    const fetchFn = stub({ 'universe/names': names({ 621: 'Caracal' }), aggregates: {} });
    const html = await (await get(`/ships/fittings?f=${encoded.payload}`, fetchFn)).text();
    expect(meta(html, 'og:title')).toBe('Caracal fitting');
  });

  it('names the hubs of a haul', async () => {
    const html = await (await get('/market/hauling?from=jita&to=amarr')).text();
    expect(meta(html, 'og:title')).toBe('Hauling · Jita → Amarr');
  });

  const field = (value) =>
    typeof value === 'string'
      ? { stringValue: value }
      : typeof value === 'number'
        ? { integerValue: String(value) }
        : { mapValue: doc(value) };
  const doc = (object) => ({
    fields: Object.fromEntries(Object.entries(object).map(([k, v]) => [k, field(v)])),
  });
  const survey = (subcollections) =>
    stub({
      ...subcollections,
      'documents/shares/abc234': doc({
        type: 'survey',
        payload: {
          v: 1,
          prefill: {
            location: { id: 30002187, name: 'Secret belt' },
            tax: { name: 'Sample Industries', pct: 10 },
          },
        },
      }),
      'universe/systems/30002187': { name: 'Amarr' },
    });

  it('shows a survey system and tax, never the typed place name', async () => {
    const fetchFn = survey({ surveyTax: {}, surveyInfo: {}, surveyScans: {} });
    const html = await (await get('/s/abc234', fetchFn)).text();
    expect(meta(html, 'og:description')).toBe('System: Amarr\nTax: Sample Industries, 10%');
  });

  it('keeps a survey location off the card when it resolves to no system', async () => {
    const fetchFn = survey({
      surveyTax: {},
      surveyScans: {},
      surveyInfo: {
        documents: [doc({ locationId: 1035466617946, locationName: 'Secret Fortizar' })],
      },
    });
    const html = await (await get('/s/abc234', fetchFn)).text();
    expect(meta(html, 'og:description')).toBe('Tax: Sample Industries, 10%');
  });

  const scan = (fields) => ({
    fields: Object.fromEntries(
      Object.entries(fields).map(([k, v]) => [
        k,
        typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v },
      ])
    ),
  });
  const scanned = (documents) =>
    survey({ surveyTax: {}, surveyInfo: {}, surveyScans: { documents } });
  const veldspar = scan({ text: 'Veldspar\t12,345\t1,234 m3\t45 km' });
  const scordite = scan({ text: 'Scordite\t5,000\t750 m3\t50 km' });

  it('names the ores of the last scan, read oldest first', async () => {
    const fetchFn = scanned([veldspar, scordite, scan({ text: '' })]);
    const html = await (await get('/s/abc234', fetchFn)).text();
    expect(meta(html, 'og:title')).toBe('Mining survey · Scordite');
    const read = fetchFn.mock.calls
      .map(([url]) => String(url))
      .find((u) => u.includes('surveyScans'));
    expect(read).toContain('orderBy=createdAt');
    expect(read).not.toContain('desc');
  });

  it('follows later pages and skips a scan it cannot read', async () => {
    const fetchFn = survey({
      surveyTax: {},
      surveyInfo: {},
      surveyScans: (url) =>
        url.includes('pageToken')
          ? { documents: [scordite, scan({ text: 'not a scan 1' })] }
          : { documents: [veldspar], nextPageToken: 'n' },
    });
    const html = await (await get('/s/abc234', fetchFn)).text();
    expect(meta(html, 'og:title')).toBe('Mining survey · Scordite');
  });

  it('names no ore once the field is cleared', async () => {
    const fetchFn = scanned([veldspar, scan({ text: '', cleared: true })]);
    const html = await (await get('/s/abc234', fetchFn)).text();
    expect(meta(html, 'og:title')).toBe('Mining survey');
  });

  it('describes a survey setup link and its short form', async () => {
    const search = 'placeId=30002187&payeeId=98000001&rate=10';
    const fetchFn = stub({
      'universe/systems/30002187': { name: 'Amarr' },
      'universe/names': names({ 98000001: 'Sample Industries' }),
      'documents/shares/abc234': doc({ type: 'survey-start', payload: { search } }),
    });
    for (const path of [`/survey?${search}`, '/s/abc234']) {
      const html = await (await get(path, fetchFn)).text();
      expect(meta(html, 'og:description')).toBe('System: Amarr\nTax: Sample Industries, 10%');
    }
  });

  it('describes a fitting from its share code', async () => {
    const encoded = await encodeFittingShare({
      hullTypeId: 621,
      modules: { high: [], mid: [], low: [], rig: [], subsystem: [] },
      drones: [],
      fighters: [],
      cargo: [],
    });
    const fetchFn = stub({ 'universe/names': names({ 621: 'Caracal' }), aggregates: {} });
    const html = await (await get(`/ships/fittings/edit?f=${encoded.payload}`, fetchFn)).text();
    expect(meta(html, 'og:title')).toBe('Caracal fitting');
  });

  it('prices a live appraisal list', async () => {
    const encoded = await encodeAppraisalList('Tritanium 1000');
    const fetchFn = stub({
      'universe/ids': { inventory_types: [{ id: 34, name: 'Tritanium' }] },
      aggregates: { 34: { sell: { min: '5' }, buy: { max: '4' } } },
    });
    const html = await (
      await get(`/market/appraisal?list=${encoded.code}&hub=jita`, fetchFn)
    ).text();
    expect(meta(html, 'og:title')).toBe('Appraisal · 5.00k ISK in Jita');
    expect(meta(html, 'og:description')).toContain('Buy 4.00k ISK');
  });
});
