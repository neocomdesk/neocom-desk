import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { load_eft, save_esf_link } from '@eveshipfit/dogma-engine';
import { loadRealDogmaEngine } from './__fixtures__/realDogmaEngine';
import { eveShipEft } from './eveShipLink';

const EFT = ['[Rifter, Shared]', 'Damage Control II', '', '125mm Gatling AutoCannon I, EMP S'].join(
  '\n'
);
const zipped = (text: string) => gzipSync(text).toString('base64');

beforeAll(async () => {
  await loadRealDogmaEngine();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('eveShipEft', () => {
  it('reads the link eveship.fit writes today', async () => {
    const eft = await eveShipEft(`esf1:${save_esf_link(load_eft(EFT))}`);
    expect(eft).toContain('[Rifter, Shared]');
    expect(eft).toContain('125mm Gatling AutoCannon I, EMP S');
  });

  it.each([
    ['v1', '587,Shared,\n27,484,1\n11,2048,1'],
    ['v2', '587,Shared,\n27,484,1,,Active\n11,2048,1'],
    ['v3', 'ship,587,Shared,\nmodule,High,1,484,Active,\nmodule,Low,1,2048,Active,'],
  ])('reads an older %s link', async (version, payload) => {
    const eft = await eveShipEft(`${version}:${zipped(payload)}`);
    expect(eft).toContain('[Rifter, Shared]');
    expect(eft).toContain('125mm Gatling AutoCannon I');
    expect(eft).toContain('Damage Control II');
  });

  it('reads an eft link whose pluses the address turned into spaces', async () => {
    expect(await eveShipEft(`eft:${zipped(EFT).replaceAll('+', ' ')}`)).toBe(EFT);
  });

  it('refuses a broken link and one that unpacks to far too much', async () => {
    await expect(eveShipEft('esf1:nope')).rejects.toThrow();
    await expect(eveShipEft('v3:!!')).rejects.toThrow();
    await expect(eveShipEft(`eft:${zipped('x'.repeat(300 * 1024))}`)).rejects.toThrow(/cap/);
  });
});
