import { describe, it, expect } from 'vitest';
import { applyPackagedVolumes } from './bakeCsv.mjs';

describe('applyPackagedVolumes', () => {
  it('sets the packaged volume on every type whose packaged figure differs, hulls included', () => {
    const typeMap = {
      12003: { name: 'Zealot', groupID: 358, volume: 118000 },
      34: { name: 'Tritanium', groupID: 18, volume: 0.01 },
      99: { name: 'Unlisted', groupID: 1, volume: 5 },
    };
    const packaged = new Map([
      [12003, 10000],
      [34, 0.01],
    ]);
    const applied = applyPackagedVolumes(typeMap, packaged);
    expect(applied).toBe(1);
    expect(typeMap[12003].packagedVolume).toBe(10000);
    expect(typeMap[34].packagedVolume).toBeUndefined();
    expect(typeMap[99].packagedVolume).toBeUndefined();
  });
});
