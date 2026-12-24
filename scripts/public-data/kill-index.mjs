import { readFileSync } from 'node:fs';
import { runKillIndex } from '../../functions/lib/publicDataKillIndex.js';

const sde = (name) =>
  JSON.parse(readFileSync(new URL(`../../public/data/${name}`, import.meta.url), 'utf8'));
const hulls = sde('shipMass.json');
const modules = sde('fittingSlots.json');
const pods = new Set([670, 33328]);

await runKillIndex(process.env, {
  isPod: (typeId) => pods.has(typeId),
  isShip: (typeId) => typeId in hulls && !pods.has(typeId),
  isModule: (typeId) => typeId in modules,
});
