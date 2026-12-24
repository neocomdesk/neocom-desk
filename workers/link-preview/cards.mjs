import {
  appraisalItemsFromSnapshot,
  parseAppraisalSnapshot,
} from '@/engine/market/appraisalSnapshot';
import { buildAppraisal } from '@/engine/market/appraisal';
import { decodeAppraisalList } from '@/engine/market/appraisalListCode';
import { parseAppraisalPaste } from '@/engine/market/appraisalPaste';
import { parseMarketParams, parsePositiveInt } from '@/engine/market/urlState';
import { decodeFittingShare } from '@/engine/fittings/fittingShare';
import { parseFittingSharePayload } from '@/engine/fittings/fittingSharePayload';
import { parseDscanSnapshot } from '@/engine/pilotList/dscanSnapshot';
import {
  needsLossHistory,
  recentKillsOf,
  threatVerdict,
  THREAT_WINDOW_DAYS,
} from '@/engine/pilotList/threatVerdict';
import { parseStartLink } from '@/engine/survey/startLink';
import { parseSurveyScan } from '@/engine/survey/parseScan';
import { parseBattlePath } from '@/engine/losses/battleLink';
import { parseStopRefs } from '@/engine/route/stopRef';
import { TRADE_HUBS } from '@/market/hubs';
import { parsePricePercentParam } from '@/features/market/pricePercent';
import { parseKillHistory, parsePilotStats, PILOT_KILLMAIL_LIMIT } from '@/lib/zkillboard';
import { killerRatio } from '@/features/travel/zkillFigures';
import {
  characterPortraitUrl,
  corporationLogoUrl,
  typeBlueprintIconUrl,
  typeIconUrl,
  typeRenderUrl,
} from '@/lib/eveImages';
import { isNpcStationId } from '@/esi/locationIds';
import { chunk } from '@/lib/chunk';
import { trimPath } from './pages.mjs';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FLEET_PATH = new RegExp(`^/(?:fleets|share/fleet)/(${UUID})$`);
const SHARE_PATH = /^\/(?:s|share)\/([0-9A-Za-z]{6,9})$/;
const BATTLE_PATH = /^\/(?:battle|travel\/battles)(\/.+)$/;
const KILLMAIL = /^killmail-(\d+)-([0-9a-f]{40})$/;
const FITTING_PATHS = ['/ships/fittings', '/ships/fittings/edit', '/share/fitting'];
const THREAT = {
  dangerous: ['Dangerous', '#f0454b'],
  active: ['Active', '#f0a020'],
  low: ['Low', '#4cc2ff'],
  inactive: ['Quiet', '#8a9bb5'],
};
const MAX_ROUTE_POINTS = 6;
const MAX_APPRAISAL_NAMES = 500;
const PRICE_BATCH = 200;
const FIRST_PLAYER_CORP = 2_000_000;
export const CARD_PARAMS = [
  'info',
  'placeId',
  'payeeId',
  'payee',
  'rate',
  'f',
  'list',
  'hub',
  'region',
  'type',
  'percent',
  'from',
  'to',
  'stops',
  'ret',
  'opt',
  'pref',
  'pilot',
  'system',
  'product',
  'sourcing.type',
];
const clip = (text, max = 60) => {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}\u2026` : clean;
};
const isk = (value) => {
  for (const [unit, size] of [
    ['T', 1e12],
    ['B', 1e9],
    ['M', 1e6],
    ['k', 1e3],
  ]) {
    if (value >= size) return `${(value / size).toFixed(value / size < 10 ? 2 : 1)}${unit} ISK`;
  }
  return `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })} ISK`;
};
const count = (n) => Math.round(n).toLocaleString('en-US');
const eveTime = (ms) =>
  `${new Date(ms).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} EVE`;
const capital = (word) => String(word).replace(/^./, (c) => c.toUpperCase());
const card = (title, lines, extra = {}) => ({
  title: clip(title, 90),
  description: lines.filter(Boolean).join('\n'),
  ...extra,
});
const taxLine = (name, pct) => name && typeof pct === 'number' && `Tax: ${clip(name, 40)}, ${pct}%`;
const hubFor = (id) => TRADE_HUBS.find((hub) => hub.id === id) ?? TRADE_HUBS[0];
const topNames = (names) => [...new Set(names)].slice(0, 3).join(', ');
const override = (doc, prefill) => (doc === undefined ? null : doc === null ? prefill : doc);

async function killmailCard(src, id, hash) {
  const [mail, zkill] = await Promise.all([
    src.esi(`/killmails/${id}/${hash}/`),
    src.zkill(`/killID/${id}/`).catch(() => []),
  ]);
  const { victim } = mail;
  const names = await src.names([
    victim.character_id ?? victim.corporation_id,
    victim.ship_type_id,
    mail.solar_system_id,
  ]);
  const ship = names.get(victim.ship_type_id);
  const value = zkill[0]?.zkb?.totalValue;
  return card(
    `Loss \u00b7 ${ship}`,
    [
      `${names.get(victim.character_id ?? victim.corporation_id) ?? 'Someone'} lost a ${ship}`,
      `In ${names.get(mail.solar_system_id)}`,
      value ? isk(value) : null,
      eveTime(Date.parse(mail.killmail_time)),
    ],
    { image: typeRenderUrl(victim.ship_type_id, 128) }
  );
}

async function pilotCard(src, id, now) {
  const [info, [affiliation], statsBody, killBody] = await Promise.all([
    src.esi(`/characters/${id}/`),
    src.affiliation(id).catch(() => [null]),
    src.zkill(`/stats/characterID/${id}/kills/`).catch(() => null),
    src.zkill(`/kills/characterID/${id}/`).catch(() => null),
  ]);
  const read = parsePilotStats(statsBody);
  const stats = read?.kind === 'stats' ? read.stats : null;
  const verdict =
    read && Array.isArray(killBody)
      ? await threatOf(src, id, killBody, stats, now).catch(() => null)
      : null;
  const { corporation_id: corporationId, alliance_id: allianceId } = affiliation ?? info;
  const ships = (stats?.topShips ?? []).slice(0, 3).map((ship) => ship.shipTypeId);
  const names = await src.names([corporationId, allianceId, ...ships]);
  const [level, color] = verdict ? THREAT[verdict.level] : [null, undefined];
  const recent = verdict?.recentKills;
  const shown = recent >= PILOT_KILLMAIL_LIMIT ? `${PILOT_KILLMAIL_LIMIT}+` : recent;
  return card(
    `${info.name} \u00b7 pilot lookup`,
    [
      level &&
        `Threat: ${level}${recent ? ` \u00b7 ${shown} kills in ${THREAT_WINDOW_DAYS} days` : ''}`,
      [names.get(corporationId), names.get(allianceId)].filter(Boolean).join(' \u00b7 '),
      typeof info.security_status === 'number' &&
        `Security status ${info.security_status.toFixed(1)}`,
      ships.length > 0 &&
        `Flies: ${ships
          .map((ship) => names.get(ship))
          .filter(Boolean)
          .join(', ')}`,
      level && `Read ${new Date(now).toISOString().slice(0, 10)}`,
    ],
    { image: characterPortraitUrl(id, 128), color, partial: !verdict }
  );
}

async function threatOf(src, id, killBody, stats, now) {
  const kills = parseKillHistory(killBody.slice(0, PILOT_KILLMAIL_LIMIT), id);
  if (killBody.length > 0 && kills.length === 0) return null;
  let lossTimesMs = null;
  if (needsLossHistory(kills, now)) {
    const losses = await src.zkill(`/losses/characterID/${id}/`);
    lossTimesMs = parseKillHistory(losses.slice(0, PILOT_KILLMAIL_LIMIT), id).map(
      (loss) => loss.timeMs
    );
  }
  const verdict = threatVerdict({
    kills,
    dangerRatio: stats?.dangerRatio ?? null,
    killerRatio: stats ? killerRatio(stats) : null,
    lossTimesMs,
    nowMs: now,
  });
  return { ...verdict, recentKills: recentKillsOf(kills, now).length };
}

async function marketCard(src, typeId, hubId, regionId) {
  const region = !hubId && typeof regionId === 'number' ? regionId : null;
  const hub = hubFor(hubId);
  const where = region ? { region } : { station: hub.stationId };
  const [names, prices] = await Promise.all([
    src.names([typeId, region]),
    src.prices(where, [typeId]),
  ]);
  const { sell, buy } = prices.get(typeId);
  return card(
    `${names.get(typeId)} \u00b7 ${region ? names.get(region) : capital(hub.id)}`,
    [
      sell && `Sell ${isk(sell)}`,
      buy && `Buy ${isk(buy)}`,
      sell && buy && sell > buy && `Spread ${(((sell - buy) / sell) * 100).toFixed(1)}%`,
    ],
    { image: typeIconUrl(typeId, 128) }
  );
}

async function typeCard(src, typeId, lead, image = typeIconUrl) {
  const [names, prices] = await Promise.all([
    src.names([typeId]),
    src.prices({ station: TRADE_HUBS[0].stationId }, [typeId]),
  ]);
  const { sell } = prices.get(typeId);
  return card(`${lead}: ${names.get(typeId)}`, [sell && `Sells for ${isk(sell)} in Jita`], {
    image: image(typeId, 128),
  });
}

function appraisalCard(snapshot, extra) {
  const { totals, rows } = buildAppraisal(
    appraisalItemsFromSnapshot(snapshot),
    snapshot.pricePercent
  );
  const hub = capital(snapshot.hub);
  const dearest = [...snapshot.items].sort(
    (a, b) => (b.sell ?? 0) * b.quantity - (a.sell ?? 0) * a.quantity
  );
  return card(
    `Appraisal \u00b7 ${isk(totals.sell)} in ${hub}`,
    [
      `Sell ${isk(totals.sell)} \u00b7 Buy ${isk(totals.buy)}`,
      `${count(rows.length)} items \u00b7 ${count(totals.volume)} m\u00b3`,
      topNames(dearest.map((item) => item.name)),
      extra,
    ],
    { image: typeIconUrl(snapshot.items[0].typeId, 128) }
  );
}

async function listCard(src, code, hubId, percent) {
  const decoded = await decodeAppraisalList(code);
  if (!decoded.ok) return null;
  const entries = parseAppraisalPaste(decoded.text);
  if (entries.length === 0 || entries.length > MAX_APPRAISAL_NAMES) return null;
  const hub = hubFor(hubId);
  const ids = await src.typeIds(entries.map((e) => e.name));
  const known = entries
    .map((e) => ({ ...e, typeId: ids.get(e.name.toLowerCase()) }))
    .filter((e) => e.typeId);
  if (known.length === 0) return null;
  const batches = await Promise.all(
    chunk(
      known.map((e) => e.typeId),
      PRICE_BATCH
    ).map((batch) => src.prices({ station: hub.stationId }, batch))
  );
  const prices = new Map(batches.flatMap((batch) => [...batch]));
  const items = known.map((e) => ({ ...e, ...prices.get(e.typeId), unitVolume: 0 }));
  const { totals } = buildAppraisal(items, percent ?? 100);
  return card(
    `Appraisal \u00b7 ${isk(totals.sell)} in ${capital(hub.id)}`,
    [
      `Sell ${isk(totals.sell)} \u00b7 Buy ${isk(totals.buy)}`,
      `${count(entries.length)} items \u00b7 ${percent ?? 100}%`,
      topNames(known.map((e) => e.name)),
    ],
    { image: typeIconUrl(known[0].typeId, 128) }
  );
}

function sharedAppraisalCard(payload) {
  const snapshot = parseAppraisalSnapshot(payload);
  if (!snapshot?.items.length) return null;
  return appraisalCard(
    snapshot,
    `${snapshot.pricePercent}% \u00b7 priced ${eveTime(snapshot.generatedAt)}`
  );
}

async function fittingCard(src, code) {
  const decoded = await decodeFittingShare(code);
  if (!decoded.ok) return null;
  const { hullTypeId, modules } = decoded.value;
  const fitted = Object.values(modules).flat().filter(Boolean);
  const ids = [hullTypeId, ...fitted.map((m) => m.typeId)];
  const [names, prices] = await Promise.all([
    src.names(ids),
    src.prices({ station: TRADE_HUBS[0].stationId }, ids).catch(() => new Map()),
  ]);
  const hull = names.get(hullTypeId);
  const value = ids.reduce((n, id) => n + (prices.get(id)?.sell ?? 0), 0);
  return card(
    `${hull} fitting`,
    [
      topNames(fitted.map((m) => names.get(m.typeId)).filter(Boolean)),
      `${fitted.length} modules`,
      value > 0 && `About ${isk(value)} in Jita`,
    ],
    { image: typeRenderUrl(hullTypeId, 128) }
  );
}

function tally(names) {
  const counts = new Map();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function dscanCard(payload) {
  const scan = parseDscanSnapshot(payload);
  if (!scan) return null;
  const top = tally(scan.rows.map((r) => r.typeName)).slice(0, 4);
  return card(
    `D-scan \u00b7 ${scan.rows.length} objects`,
    [top.map(([n, c]) => `${c}\u00d7 ${clip(n, 30)}`).join(' \u00b7 ')],
    {
      image: typeIconUrl(scan.rows[0].typeId, 128),
    }
  );
}

async function systemName(src, id) {
  if (id >= 30000000 && id < 33000000) return (await src.esi(`/universe/systems/${id}/`)).name;
  if (isNpcStationId(id)) {
    const station = await src.esi(`/universe/stations/${id}/`);
    return (await src.esi(`/universe/systems/${station.system_id}/`)).name;
  }
  return null;
}

const rocksOf = (text) =>
  parseSurveyScan(
    String(text ?? '')
      .split('\n')
      .filter((line) => line.length < 200)
      .join('\n')
  );

async function surveyCard(src, shareId, payload) {
  const base = `shares/${shareId}`;
  const [tax, info, scan] = await Promise.all([
    src.newest(`${base}/surveyTax`).catch(() => undefined),
    src.newest(`${base}/surveyInfo`).catch(() => undefined),
    src.latest(`${base}/surveyScans`, (doc) => doc.cleared || rocksOf(doc.text)).catch(() => null),
  ]);
  const rate = override(tax, payload?.prefill?.tax);
  const placeId = override(info, { locationId: payload?.prefill?.location?.id })?.locationId;
  const system = placeId ? await systemName(src, placeId).catch(() => null) : null;
  const rocks = rocksOf(scan?.text) ?? [];
  const ores = topNames(rocks.map((r) => r.ore));
  return card(ores ? `Mining survey \u00b7 ${ores}` : 'Mining survey', [
    system && `System: ${system}`,
    taxLine(rate?.name, rate?.pct),
    !system && !rate?.name && 'Live ore survey. Open it to see the rocks.',
  ]);
}

async function surveyStartCard(src, search) {
  const { place, payee, rate } = parseStartLink(search);
  const [system, names] = await Promise.all([
    place?.id ? systemName(src, place.id).catch(() => null) : null,
    src.names([payee?.id]).catch(() => new Map()),
  ]);
  const tax = rate !== null && taxLine(names.get(payee?.id) ?? payee?.name, rate);
  if (!system && !tax) return null;
  return card('Start a mining survey', [system && `System: ${system}`, tax]);
}

async function fleetCard(src, opId) {
  const op = await src.fleetOp(opId);
  if (!op) return null;
  const hull = op.fits?.[0]?.shipTypeId;
  const names = await src.names((op.fits ?? []).map((f) => f.shipTypeId)).catch(() => new Map());
  return card(
    `${clip(op.name) || 'Fleet Op'} \u00b7 Fleet Op`,
    [
      `${capital(op.type)} \u00b7 ${eveTime(op.startsAt)}`,
      op.formUp && `Form up: ${clip(op.formUp)}`,
      op.creatorName && `FC: ${clip(op.creatorName)}`,
      names.size > 0 && `Fits: ${topNames([...names.values()])}`,
      op.reimbursement && 'SRP offered',
    ],
    hull ? { image: typeRenderUrl(hull, 128) } : {}
  );
}

async function shareCard(src, shareId) {
  const share = await src.doc(`shares/${shareId}`);
  const { type, payload } = share;
  if (type === 'appraisal') return sharedAppraisalCard(payload);
  if (type === 'dscan') return dscanCard(payload);
  if (type === 'survey') return surveyCard(src, shareId, payload);
  if (type === 'survey-start') {
    return surveyStartCard(src, payload?.search ?? '');
  }
  if (type === 'fitting') {
    const fit = parseFittingSharePayload(payload);
    return fit ? fittingCard(src, fit.code) : null;
  }
  if (type === 'fleet-op') {
    const opId = new URLSearchParams(payload?.search ?? '').get('fleetOp');
    return opId && new RegExp(`^${UUID}$`).test(opId) ? fleetCard(src, opId) : null;
  }
  return null;
}

async function routeJumps(src, ids, preference) {
  if (ids.length < 2) return null;
  const legs = await Promise.all(ids.slice(1).map((id, i) => src.route(ids[i], id, preference)));
  return legs.reduce((n, leg) => n + leg.route.length - 1, 0);
}

async function routeCard(src, query) {
  const from = parsePositiveInt(query.get('from'));
  const to = parsePositiveInt(query.get('to'));
  const points = [
    from,
    ...parseStopRefs(query.get('stops')).map((stop) => stop.systemId),
    to,
  ].filter(Boolean);
  if (points.length === 0) return null;
  const ids = from && query.get('ret') === '1' ? [...points, from] : points;
  const names = await src.names(ids);
  const path = ids.map((id) => names.get(id)).filter(Boolean);
  if (!from) {
    return card(`Route \u00b7 to ${path.at(-1)}`, [
      path.length > 1 && `Via ${topNames(path.slice(0, -1))}`,
    ]);
  }
  const ordered = query.get('opt') !== '1';
  const preference =
    { shortest: 'Shorter', 'avoid-highsec': 'LessSecure' }[query.get('pref')] ?? 'Safer';
  const jumps =
    ordered && ids.length <= MAX_ROUTE_POINTS
      ? await routeJumps(src, ids, preference).catch(() => null)
      : null;
  return card(`Route \u00b7 ${path.length > 1 ? `${path[0]} \u2192 ${path.at(-1)}` : path[0]}`, [
    jumps !== null && `${jumps} jumps`,
    path.length > 2 && `Via ${topNames(path.slice(1, -1))}`,
  ]);
}

async function mapCard(src, query) {
  const systemId = parsePositiveInt(query.get('system'));
  const id = systemId ?? parsePositiveInt(query.get('region'));
  if (!id) return null;
  if (!systemId)
    return card(`Star map \u00b7 ${(await src.names([id])).get(id)}`, [
      'Region on the New Eden map.',
    ]);
  const system = await src.esi(`/universe/systems/${id}/`);
  return card(`Star map \u00b7 ${system.name}`, [`Security ${system.security_status.toFixed(1)}`]);
}

async function battleCard(src, { systemName: named, at }) {
  const system = await src.systemNamed(named);
  return system
    ? card(`Battle in ${system}`, [eveTime(at), 'Who fought, what they lost and the ISK total.'])
    : null;
}

async function corpCard(src, id, lead, line) {
  const corp = await src.esi(`/corporations/${id}/`);
  return card(
    `${lead} ${corp.name}`,
    [
      id >= FIRST_PLAYER_CORP &&
        `${corp.name} [${corp.ticker}] \u00b7 ${count(corp.member_count)} ${corp.member_count === 1 ? 'member' : 'members'}`,
      line,
    ],
    {
      image: corporationLogoUrl(id, 128),
    }
  );
}

export function dataCard(url, src, now) {
  const path = trimPath(url.pathname);
  const q = url.searchParams;
  const killmail = KILLMAIL.exec(q.get('info') ?? '');
  if (killmail) return () => killmailCard(src, killmail[1], killmail[2]);

  if (path === '/survey' && q.size > 0) return () => surveyStartCard(src, url.search);

  const fleet = FLEET_PATH.exec(path);
  if (fleet) return () => fleetCard(src, fleet[1]);

  if (FITTING_PATHS.includes(path) && q.get('f')) {
    return () => fittingCard(src, q.get('f'));
  }
  const share = SHARE_PATH.exec(path);
  if (share) return () => shareCard(src, share[1]);

  const { typeId, hubId, regionId } = parseMarketParams((key) => q.get(key));
  if ((path === '/market' || path === '/market/browser') && typeId) {
    return () => marketCard(src, typeId, hubId, regionId);
  }
  if (path === '/market/appraisal' && q.get('list')) {
    return () =>
      listCard(src, q.get('list'), q.get('hub'), parsePricePercentParam(q.get('percent')));
  }
  const haul = [q.get('from'), q.get('to')];
  if (path === '/market/hauling' && haul.every((id) => TRADE_HUBS.some((hub) => hub.id === id))) {
    return async () =>
      card(`Hauling \u00b7 ${haul.map((hub) => capital(hub)).join(' \u2192 ')}`, [
        'What to haul between these hubs.',
      ]);
  }
  if ((path === '/travel/pilot' || path === '/pilot-lookup') && parsePositiveInt(q.get('pilot')))
    return () => pilotCard(src, parsePositiveInt(q.get('pilot')), now);
  if (path === '/travel/route' || path === '/travel') {
    if (q.get('stops') || q.get('to')) return () => routeCard(src, q);
  }
  const battle = parseBattlePath(BATTLE_PATH.exec(path)?.[1] ?? '');
  if (battle) return () => battleCard(src, battle);
  if (path === '/travel/map' || path === '/share/map') return () => mapCard(src, q);
  if (path === '/industry/plans' && parsePositiveInt(q.get('product')))
    return () => typeCard(src, parsePositiveInt(q.get('product')), 'Build');
  if (path === '/planetary-industry/plan' || path === '/planetary-industry/map') {
    const id = parsePositiveInt(q.get('product')) ?? parsePositiveInt(q.get('type'));
    if (id) return () => typeCard(src, id, 'PI product');
  }
  if (
    (path === '/bpc-contracts' || path === '/industry/sourcing') &&
    parsePositiveInt(q.get('sourcing.type'))
  ) {
    return () =>
      typeCard(
        src,
        parsePositiveInt(q.get('sourcing.type')),
        'Blueprint copies',
        typeBlueprintIconUrl
      );
  }
  const lp = /^\/wallet\/(?:lp-store|loyalty)\/(\d+)$/.exec(path);
  if (lp) return () => corpCard(src, lp[1], 'LP store \u00b7', 'What their loyalty points buy');
  const apply = /^\/apply\/(\d+)$/.exec(path);
  if (apply) return () => corpCard(src, apply[1], 'Apply to', 'Log in with EVE to apply');
  return null;
}
