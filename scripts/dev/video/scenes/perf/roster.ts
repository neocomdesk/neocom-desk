import { ARDEN, CORPORATION, MIRA, STATIONS, SYSTEMS, TOBIN } from '../../world/cast';
import { characterAssets, type AssetRow } from '../../world/assets';
import { industryJobs } from '../../world/industry';
import { OWN_ORDERS, ownPrice } from '../../world/market';
import { characterAttributes, characterSkillQueue, characterSkills } from '../../world/skills';
import { BALANCES, walletBooks } from '../../world/wallet';
import { worldNow } from '../../world/clock';
import { detailFor, withVariants } from '../../../../../e2e/support/piColonies';
import { DAY_MS, HOUR_MS } from '../../../../../src/lib/age';

export const PERF_ASSETS_PER_PILOT = 600;
export const PERF_JOBS_PER_PILOT = 10;
export const PERF_ORDERS_PER_PILOT = OWN_ORDERS.length;
export const PERF_COLONIES_PER_PILOT = withVariants({}).length;

const ID_BASE = 90_100_000;
const TEMPLATES = [ARDEN, MIRA, TOBIN];

export interface PerfPilot {
  id: number;
  index: number;
  name: string;
  ownerHash: string;
  templateId: number;
}

export function perfPilots(count: number, longNames = false): PerfPilot[] {
  return Array.from({ length: count }, (_, index) => {
    const n = String(index + 1).padStart(2, '0');
    return {
      id: ID_BASE + index,
      index,
      name: longNames || index % 3 === 2 ? `Bartholomew Featherstonehaugh ${n}` : `Perf Pilot ${n}`,
      ownerHash: `PERF-${n}`,
      templateId: TEMPLATES[index % TEMPLATES.length].id,
    };
  });
}

const unique = (pilot: PerfPilot, serial: number) => (pilot.index + 1) * 1_000_000 + serial;

export function perfAssets(pilot: PerfPilot): AssetRow[] {
  const template = characterAssets(pilot.templateId);
  const position = new Map(template.map((row, at) => [row.item_id, at]));
  return Array.from({ length: PERF_ASSETS_PER_PILOT }, (_, serial) => {
    const at = serial % template.length;
    const row = template[at];
    const parent = position.get(row.location_id);
    return {
      ...row,
      item_id: unique(pilot, serial),
      location_id: parent === undefined ? row.location_id : unique(pilot, serial - at + parent),
    };
  });
}

function orders(pilot: PerfPilot) {
  return OWN_ORDERS.map((spec, serial) => ({
    order_id: unique(pilot, serial),
    type_id: spec.typeId,
    region_id: 10000002,
    location_id: spec.station,
    is_buy_order: spec.buy ?? false,
    is_corporation: false,
    price: ownPrice(spec),
    volume_total: spec.total,
    volume_remain: spec.remain,
    min_volume: 1,
    issued: new Date(worldNow() - spec.ageHours * HOUR_MS).toISOString(),
    duration: spec.duration ?? 90,
    range: spec.buy ? 'station' : 'region',
  }));
}

function jobs(pilot: PerfPilot) {
  const template = industryJobs(MIRA.id);
  return Array.from({ length: PERF_JOBS_PER_PILOT }, (_, serial) => ({
    ...template[serial % template.length],
    job_id: unique(pilot, serial),
  }));
}

export function perfAnswer(pilot: PerfPilot, rest: string): unknown {
  const colonies = withVariants({});
  const planet = /^planets\/(\d+)$/.exec(rest);
  if (planet) {
    const colony = colonies.find((entry) => entry.planetId === Number(planet[1]));
    return colony ? detailFor(colony, worldNow()) : {};
  }
  switch (rest) {
    case '':
      return {
        name: pilot.name,
        corporation_id: CORPORATION.id,
        birthday: '2020-01-01T00:00:00Z',
        bloodline_id: 1,
        gender: 'female',
        race_id: 1,
        security_status: 1,
      };
    case 'skills':
      return characterSkills(pilot.templateId);
    case 'skillqueue':
      return characterSkillQueue(pilot.templateId);
    case 'attributes':
      return characterAttributes(pilot.templateId);
    case 'wallet':
      return BALANCES[pilot.templateId];
    case 'wallet/journal':
      return walletBooks(pilot.templateId).journal;
    case 'wallet/transactions':
      return walletBooks(pilot.templateId).transactions;
    case 'orders':
      return orders(pilot);
    case 'assets':
      return perfAssets(pilot);
    case 'industry/jobs':
      return jobs(pilot);
    case 'planets':
      return colonies.map((colony) => ({
        solar_system_id: colony.systemId,
        planet_id: colony.planetId,
        planet_type: colony.type,
        owner_id: pilot.id,
        last_update: new Date(worldNow() - DAY_MS).toISOString(),
        upgrade_level: colony.level,
        num_pins: colony.extracts.length + 1,
      }));
    case 'location':
      return { solar_system_id: SYSTEMS.jita, station_id: STATIONS.jita };
    case 'ship':
      return {
        ship_item_id: unique(pilot, 0),
        ship_name: `${pilot.name} ship`,
        ship_type_id: 17715,
      };
    case 'online':
      return { online: false };
    case 'clones':
      return { jump_clones: [] };
    case 'mail/labels':
      return { labels: [], total_unread_count: 0 };
    case 'roles':
    case 'fatigue':
      return {};
    default:
      return [];
  }
}
