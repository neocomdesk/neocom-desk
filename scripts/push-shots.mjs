#!/usr/bin/env node

import { ROOT } from './lib/paths.mjs';
import { pushShots } from './lib/pushShots.mjs';

const [name, dir] = process.argv.slice(2);
if (!name || !dir) {
  console.error('usage: node scripts/push-shots.mjs <name> <folder with the images>');
  process.exit(2);
}

try {
  console.log(JSON.stringify(pushShots({ name, dir, repo: ROOT }), null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
