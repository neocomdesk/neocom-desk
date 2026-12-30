import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { bakeHullColors, bakeSkinrColors } from '../lib/skinrColors.mjs';
import { ROOT } from '../lib/paths.mjs';

const OUT = path.join(ROOT, 'public/data/skinrColors.json');
const HULLS_OUT = path.join(ROOT, 'public/data/hullColors.json');
const EXPECTED = 350;

const build = process.argv[2];
if (!build) {
  console.error('usage: node scripts/hologram-skins/skinr-colors.mjs <hologram build folder>');
  process.exit(1);
}
const paints = path.join(build, 'paints');
const file = (await readdir(paints)).find((name) => /^designs\.\w+\.json$/.test(name));
if (!file) throw new Error(`${paints}: no designs file; build with a viewer that wears designs`);
const designs = JSON.parse(await readFile(path.join(paints, file), 'utf8'));
const index = JSON.parse(await readFile(path.join(build, 'skins.json'), 'utf8'));
const colors = bakeSkinrColors(designs.materials);
const count = Object.keys(colors).length;
if (count < EXPECTED) throw new Error(`${file}: ${count} colours, expected ${EXPECTED}+`);
const hulls = bakeHullColors(index, designs);
const painted = Object.keys(hulls).length;
const known = Object.keys(designs.types).length;
if (painted < known) throw new Error(`skins.json: colours for ${painted} of ${known} ships`);
await writeFile(OUT, JSON.stringify(colors));
console.log(`skinrColors.json: ${count} colours`);
await writeFile(HULLS_OUT, JSON.stringify(hulls));
console.log(`hullColors.json: ${painted} ships`);
