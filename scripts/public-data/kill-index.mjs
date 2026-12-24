import { readFileSync } from 'node:fs';
import { isPodTypeId } from '../../functions/lib/podTypes.js';
import { runKillIndex } from '../../functions/lib/publicDataKillIndex.js';

const sde = (name) =>
  JSON.parse(readFileSync(new URL(`../../public/data/${name}`, import.meta.url), 'utf8'));
const hulls = sde('shipMass.json');
const modules = sde('fittingSlots.json');

await runKillIndex(process.env, {
  isShip: (typeId) => typeId in hulls && !isPodTypeId(typeId),
  isModule: (typeId) => typeId in modules,
});
