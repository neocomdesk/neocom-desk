#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseChangelog } from '../src/features/help/changelogEntries.ts';
import { discordMessages, postText } from './lib/changelogPost.mjs';
import { ROOT } from './lib/paths.mjs';

const [entry] = parseChangelog(
  readFileSync(path.join(ROOT, 'src/features/help/changelog.md'), 'utf8')
);
const messages = discordMessages(postText(entry));

if (process.argv.includes('--dry-run')) {
  console.log(messages.join('\n\n----- next message -----\n\n'));
  process.exit(0);
}

const webhook = process.env.DISCORD_CHANGELOG_WEBHOOK;
if (!webhook) {
  console.error('DISCORD_CHANGELOG_WEBHOOK is not set');
  process.exit(2);
}

const from = Number(process.argv.find((arg) => arg.startsWith('--from='))?.slice(7) ?? 1);

for (const [index, content] of messages.entries()) {
  if (index + 1 < from) continue;
  let status;
  try {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] }, flags: 4 }),
    });
    status = response.ok ? null : response.status;
  } catch {
    status = 'unreachable';
  }
  if (status !== null) {
    console.error(
      `Discord refused message ${index + 1} of ${messages.length} (${status}). Resume with --from=${index + 1}`
    );
    process.exit(1);
  }
}
console.log(`Posted ${messages.length} message(s) for ${entry.title}`);
