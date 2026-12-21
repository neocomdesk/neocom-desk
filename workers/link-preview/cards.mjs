import {
  appraisalItemsFromSnapshot,
  parseAppraisalSnapshot,
} from '@/engine/market/appraisalSnapshot';
import { buildAppraisal } from '@/engine/market/appraisal';
import { decodeAppraisalList } from '@/engine/market/appraisalListCode';
import { parseAppraisalPaste } from '@/engine/market/appraisalPaste';
import { parseMarketParams } from '@/engine/market/urlState';
import { decodeFittingShare } from '@/engine/fittings/fittingShare';
import { parseFittingSharePayload } from '@/engine/fittings/fittingSharePayload';
import { parseDscanSnapshot } from '@/engine/pilotList/dscanSnapshot';
import {
  needsLossHistory,
  recentKillsOf,
  threatVerdict,
  THREAT_WINDOW_DAYS,
} from '@/engine/pilotList/threatVerdict';
import { parseSurveyScan } from '@/engine/survey/parseScan';
import { parseStopRefs } from '@/engine/route/stopRef';
import { TRADE_HUBS } from '@/market/hubs';
import { IMAGES } from './sources.mjs';
import { trimPath } from './pages.mjs';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FLEET_PATH = new RegExp(`^/(?:fleets|share/fleet)/(${UUID})$`);
const SHARE_PATH = /^\/(?:s|share)\/([0-9A-Za-z]{6,9})$/;
const KILLMAIL = /^killmail-(\d+)-([0-9a-f]{40})$/;
const THREAT = {
  dangerous: ['Dangerous', '#f0454b'],
  active: ['Active', '#f0a020'],
  low: ['Low', '#4cc2ff'],
  inactive: ['Quiet', '#8a9bb5'],
};
const PILOT_KILLS = 25;
const MAX_ROUTE_POINTS = 6;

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
const typeImage = (id, kind = 'icon') => `${IMAGES}/types/${id}/${kind}?size=128`;
const positive = (raw) => (/^[1-9]\d{0,11}$/.test(raw ?? '') ? Number(raw) : null);
const hubFor = (id) => TRADE_HUBS.find((hub) => hub.id === id) ?? TRADE_HUBS[0];
const topNames = (names) => [...new Set(names)].slice(0, 3).join(', ');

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
    { image: typeImage(victim.ship_type_id, 'render') }
  );
}

async function pilotCard(src, id, now) {
  const info = await src.esi(`/characters/${id}/`);
  const [affiliation] = await src.affiliation(id).catch(() => [info]);
  const [stats, kills] = await Promise.all([
    src.zkill(`/stats/characterID/${id}/kills/`).catch(() => null),
    src.zkill(`/kills/characterID/${id}/`).catch(() => null),
  ]);
  const verdict =
    Array.isArray(kills) && stats
      ? await threatOf(src, id, kills, stats, now).catch(() => null)
      : null;
  const ships = (stats?.topAllTime?.find((b) => b.type === 'ship')?.data ?? [])
    .slice(0, 3)
    .map((s) => s.shipTypeID);
  const names = await src.names([affiliation.corporation_id, affiliation.alliance_id, ...ships]);
  const [level, color] = verdict ? THREAT[verdict.level] : [null, undefined];
  const recent = verdict?.recentKills;
  return card(
    `${info.name} \u00b7 pilot lookup`,
    [
      level &&
        `Threat: ${level}${recent ? ` \u00b7 ${recent >= PILOT_KILLS ? `${PILOT_KILLS}+` : recent} kills in ${THREAT_WINDOW_DAYS} days` : ''}`,
      [names.get(affiliation.corporation_id), names.get(affiliation.alliance_id)]
        .filter(Boolean)
        .join(' \u00b7 '),
      typeof info.security_status === 'number' &&
        `Security status ${info.security_status.toFixed(1)}`,
      ships.length > 0 &&
        `Flies: ${ships
          .map((s) => names.get(s))
          .filter(Boolean)
          .join(', ')}`,
      level && `Read ${new Date(now).toISOString().slice(0, 10)}`,
    ],
    { image: `${IMAGES}/characters/${id}/portrait?size=128`, color }
  );
}

async function threatOf(src, id, kills, stats, now) {
  const times = async (rows) => {
    const read = await Promise.all(
      rows.map((row) => src.esi(`/killmails/${row.killmail_id}/${row.zkb.hash}/`))
    );
    return read.map((mail) => ({ timeMs: Date.parse(mail.killmail_time), space: null }));
  };
  const records = await times(kills.slice(0, PILOT_KILLS));
  let lossTimesMs = null;
  if (needsLossHistory(records, now)) {
    const losses = await src.zkill(`/losses/characterID/${id}/`);
    lossTimesMs = (await times(losses.slice(0, 1))).map((r) => r.timeMs);
  }
  const total = (stats.shipsDestroyed ?? 0) + (stats.shipsLost ?? 0);
  const verdict = threatVerdict({
    kills: records,
    dangerRatio: stats.dangerRatio ?? null,
    killerRatio: total ? Math.round(((stats.shipsDestroyed ?? 0) / total) * 100) : null,
    lossTimesMs,
    nowMs: now,
  });
  return { ...verdict, recentKills: recentKillsOf(records, now).length };
}

async function marketCard(src, typeId, hubId) {
  const hub = hubFor(hubId);
  const [names, prices] = await Promise.all([
    src.names([typeId]),
    src.prices(hub.stationId, [typeId]),
  ]);
  const name = names.get(typeId);
  const { sell, buy } = prices.get(typeId);
  return card(
    `${name} \u00b7 ${capital(hub.id)}`,
    [
      sell && `Sell ${isk(sell)}`,
      buy && `Buy ${isk(buy)}`,
      sell && buy && `Spread ${(((sell - buy) / sell) * 100).toFixed(1)}%`,
    ],
    { image: typeImage(typeId) }
  );
}

async function typeCard(src, typeId, lead, image = 'icon') {
  const hub = TRADE_HUBS[0];
  const [names, prices] = await Promise.all([
    src.names([typeId]),
    src.prices(hub.stationId, [typeId]),
  ]);
  const name = names.get(typeId);
  const { sell } = prices.get(typeId);
  return card(`${lead}: ${name}`, [sell && `Sells for ${isk(sell)} in Jita`], {
    image: typeImage(typeId, image),
  });
}

async function listCard(src, code, hubId, percent) {
  const decoded = await decodeAppraisalList(code);
  if (!decoded.ok) return null;
  const entries = parseAppraisalPaste(decoded.text).slice(0, 200);
  if (entries.length === 0) return null;
  const hub = hubFor(hubId);
  const ids = await src.typeIds(entries.map((e) => e.name));
  const known = entries
    .map((e) => ({ ...e, typeId: ids.get(e.name.toLowerCase()) }))
    .filter((e) => e.typeId);
  if (known.length === 0) return null;
  const prices = await src.prices(
    hub.stationId,
    known.map((e) => e.typeId)
  );
  const share = (percent ?? 100) / 100;
  const total = (side) =>
    known.reduce((n, e) => n + (prices.get(e.typeId)?.[side] ?? 0) * e.quantity * share, 0);
  return card(
    `Appraisal \u00b7 ${isk(total('sell'))} in ${capital(hub.id)}`,
    [
      `Sell ${isk(total('sell'))} \u00b7 Buy ${isk(total('buy'))}`,
      `${count(entries.length)} items \u00b7 ${percent ?? 100}%`,
      topNames(known.map((e) => e.name)),
    ],
    { image: typeImage(known[0].typeId) }
  );
}

function sharedAppraisalCard(payload) {
  const snapshot = parseAppraisalSnapshot(payload);
  if (!snapshot) return null;
  const { totals, rows } = buildAppraisal(
    appraisalItemsFromSnapshot(snapshot),
    snapshot.pricePercent
  );
  const hub = capital(snapshot.hub);
  return card(
    `Appraisal \u00b7 ${isk(totals.sell)} in ${hub}`,
    [
      `Sell ${isk(totals.sell)} \u00b7 Buy ${isk(totals.buy)}`,
      `${count(rows.length)} items \u00b7 ${count(totals.volume)} m\u00b3`,
      topNames(
        [...snapshot.items]
          .sort((a, b) => (b.sell ?? 0) * b.quantity - (a.sell ?? 0) * a.quantity)
          .map((i) => i.name)
      ),
      `${snapshot.pricePercent}% \u00b7 priced ${eveTime(snapshot.generatedAt)}`,
    ],
    { image: typeImage(snapshot.items[0].typeId) }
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
    src.prices(TRADE_HUBS[0].stationId, ids).catch(() => new Map()),
  ]);
  const hull = names.get(hullTypeId);
  const value = ids.reduce((n, id) => n + (prices.get(id)?.sell ?? 0), 0);
  return card(
    `${hull} fitting`,
    [
      decoded.value.name && clip(decoded.value.name),
      topNames(fitted.map((m) => names.get(m.typeId)).filter(Boolean)),
      `${fitted.length} modules`,
      value > 0 && `About ${isk(value)} in Jita`,
    ],
    { image: typeImage(hullTypeId, 'render') }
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
      image: typeImage(scan.rows[0].typeId),
    }
  );
}

async function systemName(src, id) {
  if (id >= 30000000 && id < 33000000) return (await src.esi(`/universe/systems/${id}/`)).name;
  if (id >= 60000000 && id < 64000000) {
    const station = await src.esi(`/universe/stations/${id}/`);
    return (await src.esi(`/universe/systems/${station.system_id}/`)).name;
  }
  return null;
}

async function surveyCard(src, shareId, payload) {
  const [tax, info, scan] = await Promise.all(
    ['surveyTax', 'surveyInfo', 'surveyScans'].map((sub) =>
      src.newest(`shares/${shareId}/${sub}`).catch(() => undefined)
    )
  );
  const rate = tax ?? (tax === null ? payload?.prefill?.tax : null);
  const placeId =
    info === undefined ? null : info ? info.locationId : payload?.prefill?.location?.id;
  const system = placeId ? await systemName(src, placeId).catch(() => null) : null;
  const rocks = parseSurveyScan(scan?.text ?? '') ?? [];
  const ores = topNames(rocks.map((r) => r.ore));
  return card(ores ? `Mining survey \u00b7 ${ores}` : 'Mining survey', [
    system && `System: ${system}`,
    rate?.name && typeof rate.pct === 'number' && `Tax: ${clip(rate.name, 40)}, ${rate.pct}%`,
    !system && !rate?.name && 'Live ore survey. Open it to see the rocks.',
  ]);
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
    hull ? { image: typeImage(hull, 'render') } : {}
  );
}

async function shareCard(src, shareId) {
  const share = await src.doc(`shares/${shareId}`);
  const { type, payload } = share;
  if (type === 'appraisal') return sharedAppraisalCard(payload);
  if (type === 'dscan') return dscanCard(payload);
  if (type === 'survey') return surveyCard(src, shareId, payload);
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
  const ids = [
    positive(query.get('from')),
    ...parseStopRefs(query.get('stops')).map((s) => s.systemId),
    positive(query.get('to')),
  ].filter(Boolean);
  if (ids.length === 0) return null;
  const names = await src.names(ids);
  const path = ids.map((id) => names.get(id)).filter(Boolean);
  const preference =
    { shortest: 'Shorter', 'avoid-highsec': 'LessSecure' }[query.get('pref')] ?? 'Safer';
  const jumps = await routeJumps(src, ids.slice(0, MAX_ROUTE_POINTS), preference).catch(() => null);
  return card(`Route \u00b7 ${path.length > 1 ? `${path[0]} \u2192 ${path.at(-1)}` : path[0]}`, [
    jumps !== null && ids.length <= MAX_ROUTE_POINTS && `${jumps} jumps`,
    path.length > 2 && `Via ${topNames(path.slice(1, -1))}`,
    path.length === 1 && `To ${path[0]}`,
  ]);
}

async function mapCard(src, query) {
  const systemId = positive(query.get('system'));
  const id = systemId ?? positive(query.get('region'));
  if (!id) return null;
  if (!systemId)
    return card(`Star map \u00b7 ${(await src.names([id])).get(id)}`, [
      'Region on the New Eden map.',
    ]);
  const system = await src.esi(`/universe/systems/${id}/`);
  return card(`Star map \u00b7 ${system.name}`, [`Security ${system.security_status.toFixed(1)}`]);
}

async function corpCard(src, id, lead, line) {
  const corp = await src.esi(`/corporations/${id}/`);
  return card(
    `${lead} ${corp.name}`,
    [
      `${corp.name} [${corp.ticker}] \u00b7 ${count(corp.member_count)} ${corp.member_count === 1 ? 'member' : 'members'}`,
      line,
    ],
    {
      image: `${IMAGES}/corporations/${id}/logo?size=128`,
    }
  );
}

export function dataCard(url, src, now) {
  const path = trimPath(url.pathname);
  const q = url.searchParams;
  const killmail = KILLMAIL.exec(q.get('info') ?? '');
  if (killmail) return () => killmailCard(src, killmail[1], killmail[2]);

  const fleet = FLEET_PATH.exec(path);
  if (fleet) return () => fleetCard(src, fleet[1]);

  if ((path === '/ships/fittings/edit' || path === '/share/fitting') && q.get('f')) {
    return () => fittingCard(src, q.get('f'));
  }
  const share = SHARE_PATH.exec(path);
  if (share) return () => shareCard(src, share[1]);

  const { typeId, hubId } = parseMarketParams((key) => q.get(key));
  if ((path === '/market' || path === '/market/browser') && typeId)
    return () => marketCard(src, typeId, hubId);
  if (path === '/market/appraisal' && q.get('list')) {
    return () => listCard(src, q.get('list'), q.get('hub'), positive(q.get('percent')));
  }
  if (path === '/travel/pilot' && positive(q.get('pilot')))
    return () => pilotCard(src, positive(q.get('pilot')), now);
  if (path === '/travel/route' || path === '/travel') {
    if (q.get('stops') || q.get('to')) return () => routeCard(src, q);
  }
  if (path === '/travel/map' || path === '/share/map') return () => mapCard(src, q);
  if (path === '/industry/plans' && positive(q.get('product')))
    return () => typeCard(src, positive(q.get('product')), 'Build');
  if (path === '/planetary-industry/plan') {
    const id = positive(q.get('product')) ?? positive(q.get('type'));
    if (id) return () => typeCard(src, id, 'PI plan');
  }
  if (
    (path === '/bpc-contracts' || path === '/industry/sourcing') &&
    positive(q.get('sourcing.type'))
  ) {
    return () => typeCard(src, positive(q.get('sourcing.type')), 'Blueprint copies', 'bp');
  }
  const lp = /^\/wallet\/(?:lp-store|loyalty)\/(\d+)$/.exec(path);
  if (lp) return () => corpCard(src, lp[1], 'LP store \u00b7', 'What their loyalty points buy');
  const apply = /^\/apply\/(\d+)$/.exec(path);
  if (apply) return () => corpCard(src, apply[1], 'Apply to', 'Log in with EVE to apply');
  return null;
}
