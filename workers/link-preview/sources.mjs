import { COMPATIBILITY_DATE } from '@/esi/compatibilityDate';

const ESI = 'https://esi.evetech.net/latest';
const ZKILL = 'https://zkillboard.com/api';
const FIRESTORE =
  'https://firestore.googleapis.com/v1/projects/neocom-desk/databases/(default)/documents';
const FLEET_CALL = 'https://us-central1-neocom-desk.cloudfunctions.net/fleetCall';
const AGGREGATES = 'https://market.fuzzwork.co.uk/aggregates/';
const AGENT = 'neocom-desk-link-preview (https://neocomdesk.com)';
const TIMEOUT_MS = 2500;
const MAX_PAGES = 3;

const blockedUntil = new Map();

export function sources(fetchFn) {
  const json = async (url, init = {}) => {
    const { host } = new URL(url);
    if (Date.now() < (blockedUntil.get(host) ?? 0)) throw new Error(`rate limited ${host}`);
    const res = await fetchFn(url, {
      ...init,
      headers: {
        'X-Compatibility-Date': COMPATIBILITY_DATE,
        'X-User-Agent': AGENT,
        'User-Agent': AGENT,
        ...init.headers,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 420 || res.status === 429) {
      const seconds = Number(
        res.headers.get('retry-after') ?? res.headers.get('x-esi-error-limit-reset')
      );
      blockedUntil.set(host, Date.now() + (seconds || 60) * 1000);
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.json();
  };
  const post = (url, body) =>
    json(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const esi = (path) => json(`${ESI}${path}`);

  return {
    esi,
    zkill: (path) => json(`${ZKILL}${path}`),
    async names(ids) {
      const unique = [...new Set(ids.filter(Boolean))].slice(0, 1000);
      if (unique.length === 0) return new Map();
      const rows = await post(`${ESI}/universe/names/`, unique);
      return new Map(rows.map((row) => [row.id, row.name]));
    },
    route: (from, to, preference) =>
      post(`https://esi.evetech.net/route/${from}/${to}`, { preference }),
    affiliation: (id) => post(`${ESI}/characters/affiliation/`, [id]),
    async typeIds(names) {
      const body = await post(`${ESI}/universe/ids/`, names.slice(0, 500));
      return new Map((body.inventory_types ?? []).map((t) => [t.name.toLowerCase(), t.id]));
    },
    async systemNamed(name) {
      const body = await post(`${ESI}/universe/ids/`, [name]);
      return body.systems?.[0]?.name ?? null;
    },
    async prices(where, typeIds) {
      const unique = [...new Set(typeIds)].slice(0, 200);
      const query = new URLSearchParams({ ...where, types: unique.join(',') });
      const body = await json(`${AGGREGATES}?${query}`);
      return new Map(
        unique.map((id) => [
          id,
          {
            sell: Number(body[id]?.sell?.min) || null,
            buy: Number(body[id]?.buy?.max) || null,
          },
        ])
      );
    },
    async doc(path) {
      return decode({ mapValue: await json(`${FIRESTORE}/${path}`) });
    },
    async newest(path) {
      const body = await json(`${FIRESTORE}/${path}?pageSize=1&orderBy=createdAt%20desc`);
      const first = body.documents?.[0];
      return first ? decode({ mapValue: first }) : null;
    },
    async latest(path, keep) {
      let found = null;
      let pageToken = '';
      for (let page = 0; page < MAX_PAGES; page++) {
        const body = await json(`${FIRESTORE}/${path}?pageSize=300&orderBy=createdAt${pageToken}`);
        found =
          (body.documents ?? []).map((doc) => decode({ mapValue: doc })).findLast(keep) ?? found;
        if (!body.nextPageToken) return found;
        pageToken = `&pageToken=${encodeURIComponent(body.nextPageToken)}`;
      }
      return null;
    },
    async fleetOp(opId) {
      const body = await post(FLEET_CALL, {
        data: { action: 'readLinkFleetOpCallable', data: { opId } },
      });
      return body.result;
    },
  };
}

function decode(value) {
  if ('mapValue' in value) {
    return Object.fromEntries(
      Object.entries(value.mapValue.fields ?? {}).map(([k, v]) => [k, decode(v)])
    );
  }
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decode);
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return Date.parse(value.timestampValue);
  return value.stringValue ?? null;
}
