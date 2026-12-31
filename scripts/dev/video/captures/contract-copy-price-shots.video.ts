import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DAY_MS, MINUTE_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, MIRA } from '../world/cast';
import { worldNow } from '../world/clock';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? 'test-results/contract-copy-price-shots';
mkdirSync(OUT, { recursive: true });

const PORPOISE_BLUEPRINT = 43910;
const TRITANIUM = 34;
const LONG_NAMED_BLUEPRINT = 45545;
const CONTRACT_ID = 239300162;

const blueprint = { record_id: 1, type_id: PORPOISE_BLUEPRINT, quantity: 1, is_included: true };
const STATES = {
  unstated: [{ ...blueprint, is_singleton: false }],
  copy: [{ ...blueprint, is_singleton: true, raw_quantity: -2 }],
  live: [{ ...blueprint, is_singleton: true, raw_quantity: -2 }],
  original: [{ ...blueprint, is_singleton: true, raw_quantity: -1 }],
  several: [
    { ...blueprint, is_singleton: true, raw_quantity: -2 },
    { ...blueprint, record_id: 2, type_id: LONG_NAMED_BLUEPRINT, is_singleton: false },
    {
      ...blueprint,
      record_id: 3,
      type_id: LONG_NAMED_BLUEPRINT,
      is_singleton: true,
      raw_quantity: -2,
    },
  ],
  mixed: [
    { ...blueprint, is_singleton: true, raw_quantity: -2 },
    { record_id: 2, type_id: TRITANIUM, quantity: 90_000, is_included: true, is_singleton: false },
  ],
};

async function installListings(page: Page, ownListed: boolean) {
  const row = (contractId: number, price: number, me: number, te: number, runs: number) => ({
    contractId,
    regionId: 10000002,
    locationId: 60003760,
    typeId: PORPOISE_BLUEPRINT,
    price,
    isAuction: false,
    isBlueprintCopy: true,
    me,
    te,
    runs,
    quantity: 1,
    dateExpired: worldNow() + 5 * DAY_MS,
  });
  const rows = [
    row(1, 450_000, 10, 20, 1),
    row(2, 520_000, 10, 20, 1),
    row(3, 1_900_000, 9, 18, 5),
    row(4, 3_500_000, 0, 0, 10),
    ...(ownListed ? [row(CONTRACT_ID, 300_000, 10, 20, 1)] : []),
  ];
  const object = 'contract-offers/types/porpoise-shots.json';
  await page.route('https://data.neocomdesk.com/contract-offers/index.json*', (route) =>
    route.fulfill({
      json: {
        lastSyncedAt: worldNow(),
        regionIds: [10000002],
        types: {
          [PORPOISE_BLUEPRINT]: { count: rows.length, cheapest: 300_000, objects: [object] },
        },
      },
    })
  );
  await page.route(`https://data.neocomdesk.com/${object}*`, (route) =>
    route.fulfill({ json: rows })
  );
}

async function installContract(page: Page, items: readonly object[], live: boolean) {
  const accepted = worldNow() - 11 * DAY_MS;
  const contract = {
    contract_id: CONTRACT_ID,
    issuer_id: MIRA.id,
    issuer_corporation_id: 98000001,
    assignee_id: 0,
    acceptor_id: live ? 0 : ARDEN.id,
    type: 'item_exchange',
    status: live ? 'outstanding' : 'finished',
    title: '10/20 1 run',
    for_corporation: false,
    availability: 'public',
    date_issued: new Date(accepted - DAY_MS).toISOString(),
    ...(live
      ? {}
      : {
          date_accepted: new Date(accepted).toISOString(),
          date_completed: new Date(accepted + MINUTE_MS / 60).toISOString(),
        }),
    date_expired: new Date(accepted + 13 * DAY_MS).toISOString(),
    price: 300_000,
    volume: 0.01,
    start_location_id: 60008494,
    end_location_id: 60008494,
  };
  await page.route(`https://esi.evetech.net/characters/${ARDEN.id}/contracts*`, (route) =>
    route.fulfill({ json: [contract] })
  );
  await page.route(`https://esi.evetech.net/characters/${ARDEN.id}/contracts/*/items*`, (route) =>
    route.fulfill({ json: items })
  );
}

for (const [state, items] of Object.entries(STATES)) {
  for (const viewport of [
    { width: 1440, height: 960 },
    { width: 390, height: 844 },
  ]) {
    test(`contract detail: ${state} at ${viewport.width}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await hideSandboxNoise(page);
      await openWorld(
        page,
        `./contracts/${state === 'live' ? '' : 'history'}?open=${CONTRACT_ID}`,
        {
          warm: false,
          before: async (p) => {
            await installListings(p, state === 'live');
            await installContract(p, items, state === 'live');
          },
        }
      );
      const dialog = page.getByRole('dialog');
      await dialog.getByText('Porpoise Blueprint').first().waitFor({ timeout: 40_000 });
      await dialog.getByText(/Emperor Family Academy/).waitFor();
      await page.waitForTimeout(2_500);
      await page.screenshot({ path: `${OUT}/${state}-${viewport.width}.png`, scale: 'css' });
    });
  }
}
