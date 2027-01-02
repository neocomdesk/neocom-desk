import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MARKET_OUT_DIR } from './bakeConstants.mjs';
import { USER_AGENT } from './constants.mjs';

const SOURCE_URL = 'https://data.everef.net/structures/structures-latest.v2.json';
const MIN_STRUCTURES = 20;

export function bakeMarketStructures(structures) {
  return Object.values(structures)
    .filter(
      (row) =>
        row.is_market_structure === true && row.structure_id && row.solar_system_id && row.name
    )
    .map((row) => ({ id: row.structure_id, name: row.name, systemId: row.solar_system_id }))
    .sort((a, b) => a.id - b.id);
}

export async function refreshMarketStructures({ fetchImpl = fetch, write = writeFile } = {}) {
  try {
    const response = await fetchImpl(SOURCE_URL, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const rows = bakeMarketStructures(await response.json());
    if (rows.length < MIN_STRUCTURES) throw new Error(`only ${rows.length} market structures`);
    await write(join(MARKET_OUT_DIR, 'marketStructures.json'), JSON.stringify(rows));
    console.log(`  market/marketStructures.json: ${rows.length} structures`);
    return true;
  } catch (error) {
    console.warn(`  market/marketStructures.json kept as it was: ${error.message}`);
    return false;
  }
}
