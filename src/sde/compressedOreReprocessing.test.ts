import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ICE_PRODUCT_TYPE_IDS } from '@/engine/industry/oreBuyPlan';
import type { ReprocessingMap } from './types';

const readData = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../../public/data/${name}`, import.meta.url), 'utf8')) as T;

describe('compressed ore reprocessing data', () => {
  it('each compressed ore refines into the same portion and materials as its raw ore', () => {
    const reprocessing = readData<ReprocessingMap>('reprocessing.json');
    const compressedByRaw = readData<Record<string, number>>('compressedOreTypeIds.json');

    let compared = 0;
    const mismatches: string[] = [];
    for (const [rawId, compressedId] of Object.entries(compressedByRaw)) {
      const raw = reprocessing[rawId];
      const compressed = reprocessing[String(compressedId)];
      if (!raw || !compressed) continue;
      compared += 1;
      if (
        raw.portionSize !== compressed.portionSize ||
        JSON.stringify(raw.materials) !== JSON.stringify(compressed.materials)
      ) {
        mismatches.push(`${rawId} -> ${compressedId}`);
      }
    }

    expect(mismatches).toEqual([]);
    expect(compared).toBeGreaterThanOrEqual(180);
  });

  it('gives ice products only from ice, on the Ice Processing skill', () => {
    const ICE_PROCESSING = 18025;
    const reprocessing = readData<ReprocessingMap>('reprocessing.json');
    const compressed = Object.values(readData<Record<string, number>>('compressedOreTypeIds.json'));
    const seen = new Set<number>();
    for (const typeId of compressed) {
      const entry = reprocessing[String(typeId)];
      if (!entry) continue;
      const products = entry.materials.filter((m) => ICE_PRODUCT_TYPE_IDS.has(m.typeID));
      expect([0, entry.materials.length]).toContain(products.length);
      expect(entry.specialisationSkillID === ICE_PROCESSING).toBe(products.length > 0);
      for (const m of products) seen.add(m.typeID);
    }
    expect(seen).toEqual(ICE_PRODUCT_TYPE_IDS);
  });
});
