import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { bakeSkinrColors } from '../lib/skinrColors.mjs';
import { ROOT } from '../lib/paths.mjs';

const OUT = path.join(ROOT, 'public/data/skinrColors.json');
const EXPECTED = 350;

const build = process.argv[2];
if (!build) {
  console.error('usage: node scripts/hologram-skins/skinr-colors.mjs <hologram build folder>');
  process.exit(1);
}
const paints = path.join(build, 'paints');
const file = (await readdir(paints)).find((name) => /^designs\.\w+\.json$/.test(name));
if (!file) throw new Error(`${paints}: no designs file; build with a viewer that wears designs`);
const { materials } = JSON.parse(await readFile(path.join(paints, file), 'utf8'));
const colors = bakeSkinrColors(materials);
const count = Object.keys(colors).length;
if (count < EXPECTED) throw new Error(`${file}: ${count} colours, expected ${EXPECTED}+`);
await writeFile(OUT, JSON.stringify(colors));
console.log(`skinrColors.json: ${count} colours`);
