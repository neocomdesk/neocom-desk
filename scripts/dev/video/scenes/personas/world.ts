import type { Page } from '@playwright/test';
import { EXP_SECONDS } from '../../../../../e2e/support/mockSso';
import { DAY_MS } from '../../../../../src/lib/age';
import { worldNow } from '../../world/clock';
import { accessTokenFor, ALL_SCOPES, putRows } from '../../world/seed';
import { portraitSvg } from '../../world/portraits';
import { entityName, openWorld, warmRoster } from '../../world/world';
import { perfAnswer } from '../perf/roster';
import {
  ALTS,
  buildPlanRows,
  CORP_ID,
  feedRows,
  jobHistoryRows,
  miningRows,
  miningTaxRows,
  netWorthRows,
  NEWBIE,
  productionRunRows,
  quickbarRows,
  skillPlanRows,
  VETERAN,
  VETERAN_SETTINGS,
  walletRows,
  type Member,
} from './data';

export type Persona = 'visitor' | 'new' | 'veteran';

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

function newbieAnswer(rest: string): unknown {
  switch (rest) {
    case '':
      return {
        name: NEWBIE.name,
        corporation_id: 1_000_166,
        birthday: new Date(worldNow() - 2 * DAY_MS).toISOString(),
        bloodline_id: 1,
        gender: 'female',
        race_id: 1,
        security_status: 0,
      };
    case 'skills':
      return { skills: [], total_sp: 384_000, unallocated_sp: 0 };
    case 'attributes':
      return { charisma: 19, intelligence: 20, memory: 20, perception: 20, willpower: 20 };
    case 'wallet':
      return 5_000;
    case 'location':
      return { solar_system_id: 30000142, station_id: 60003760 };
    case 'ship':
      return { ship_item_id: 1, ship_name: 'Fresh Capsuleer’s Ibis', ship_type_id: 601 };
    case 'online':
      return { online: true };
    case 'clones':
      return {
        home_location: { location_id: 60003760, location_type: 'station' },
        jump_clones: [],
      };
    case 'mail/labels':
      return { labels: [], total_unread_count: 0 };
    case 'corporationhistory':
      return [
        {
          corporation_id: 1_000_166,
          record_id: 1,
          start_date: new Date(worldNow() - 2 * DAY_MS).toISOString(),
        },
      ];
    case 'roles':
    case 'fatigue':
      return {};
    case 'structures/mercenary-dens':
      return { mercenary_dens: [] };
    case 'mercenary-tactical-operations':
      return { operations: [] };
    case 'military-campaigns/objectives':
      return { objectives: [] };
    default:
      return [];
  }
}

async function installPersonaEsi(page: Page) {
  const alts = new Map(ALTS.map((pilot) => [pilot.id, pilot]));
  const names = new Map<number, string>([...VETERAN, NEWBIE].map((m) => [m.id, m.name]));
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    if (request.method() === 'POST' && path.startsWith('/universe/names')) {
      const ids = request.postDataJSON() as number[];
      return route.fulfill(
        reply(
          ids.map((id) =>
            names.has(id)
              ? { id, name: names.get(id), category: 'character' }
              : id === 1_000_166
                ? { id, name: 'Imperial Academy', category: 'corporation' }
                : { id, ...entityName(id) }
          )
        )
      );
    }
    if (request.method() === 'POST' && path.startsWith('/characters/affiliation')) {
      const ids = request.postDataJSON() as number[];
      if (ids.some((id) => names.has(id)))
        return route.fulfill(
          reply(
            ids.map((id) => ({
              character_id: id,
              corporation_id: id === NEWBIE.id ? 1_000_166 : CORP_ID,
            }))
          )
        );
    }
    if (path === '/corporations/1000166')
      return route.fulfill(
        reply({
          name: 'Imperial Academy',
          ticker: 'IAC',
          ceo_id: 1,
          creator_id: 1,
          member_count: 900_000,
          tax_rate: 0.11,
        })
      );
    const match = /^\/characters\/(\d+)(?:\/(.*))?$/.exec(path);
    if (!match) return route.fallback();
    const rest = (match[2] ?? '').replace(/\/$/, '');
    if (Number(match[1]) === NEWBIE.id) return route.fulfill(reply(newbieAnswer(rest)));
    const alt = alts.get(Number(match[1]));
    return alt ? route.fulfill(reply(perfAnswer(alt, rest))) : route.fallback();
  });
}

async function installPersonaImages(page: Page) {
  await page.route('https://images.evetech.net/**', async (route) => {
    const match = /^\/(characters|corporations|alliances|types)\/(\d+)\//.exec(
      new URL(route.request().url()).pathname
    );
    const id = Number(match?.[2] ?? 0);
    const kind = match?.[1] === 'types' ? 'corporations' : (match?.[1] ?? 'corporations');
    const name =
      [...VETERAN, NEWBIE].find((member) => member.id === id)?.name ?? entityName(id).name;
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      headers: { 'access-control-allow-origin': '*' },
      body: portraitSvg(name, kind as 'characters' | 'corporations' | 'alliances', id),
    });
  });
}

async function putMembers(page: Page, members: readonly Member[]) {
  await putRows(
    page,
    'characters',
    members.map((member, index) => ({
      characterId: member.id,
      name: member.name,
      ownerHash: member.ownerHash,
      addedAt: worldNow() - (400 - index) * DAY_MS,
    }))
  );
  await putRows(
    page,
    'tokens',
    members.map((member) => ({
      characterId: member.id,
      accessToken: accessTokenFor(member, ALL_SCOPES),
      refreshToken: `fake-refresh-${member.id}`,
      expiresAt: EXP_SECONDS * 1000,
      scopes: [...ALL_SCOPES],
    }))
  );
  await putRows(page, 'settings', [{ key: 'activeCharacterId', value: members[0].id }]);
}

export async function openPersona(page: Page, persona: Persona, language = 'en'): Promise<void> {
  await openWorld(page, './privacy.html', {
    visitor: true,
    warm: false,
    overview: false,
    before: async (target) => {
      await installPersonaImages(target);
      await installPersonaEsi(target);
    },
  });
  await page.evaluate((code) => localStorage.setItem('neocom.language', code), language);
  if (persona === 'visitor') return;
  if (persona === 'new') return putMembers(page, [NEWBIE]);
  await page.goto('./characters');
  await page.waitForTimeout(3_000);
  await page.goto('./privacy.html');
  await putMembers(page, VETERAN);
  await putRows(page, 'settings', VETERAN_SETTINGS);
  const wallet = walletRows();
  await putRows(page, 'walletJournalArchive', wallet.journal);
  await putRows(page, 'walletTransactionArchive', wallet.transactions);
  await putRows(page, 'walletArchiveCoverage', wallet.coverage);
  await putRows(page, 'netWorthSnapshots', netWorthRows());
  await putRows(page, 'miningLedgerHistory', miningRows());
  await putRows(page, 'industryJobHistory', jobHistoryRows());
  await putRows(page, 'buildPlans', buildPlanRows());
  await putRows(page, 'productionRuns', productionRunRows());
  await putRows(page, 'skillPlans', skillPlanRows());
  await putRows(page, 'notificationFeed', feedRows());
  await putRows(page, 'quickbars', quickbarRows());
  const tax = miningTaxRows();
  await putRows(page, 'payees', tax.payees);
  await putRows(page, 'miningTaxAssignments', tax.assignments);
  await page.goto('./characters');
  await warmRoster(page, './characters');
  await page.waitForTimeout(12_000);
}
