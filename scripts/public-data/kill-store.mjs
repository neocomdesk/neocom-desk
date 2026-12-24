import { readFileSync } from 'node:fs';
import { runKillStore } from '../../functions/lib/killStore.js';

const systems = JSON.parse(
  readFileSync(new URL('../../public/data/market/systems.json', import.meta.url), 'utf8')
);

await runKillStore(process.env, systems);
