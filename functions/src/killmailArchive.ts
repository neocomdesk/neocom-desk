import { Readable, pipeline } from 'node:stream';
import { extract as tarExtract } from 'tar-stream';
import unbzip2Stream from 'unbzip2-stream';
import { ESI_USER_AGENT } from './esiClient.js';

export const MIN_PLAUSIBLE_KILLMAILS = 3000;

export function killmailArchiveUrl(date: string): string {
  return `https://data.everef.net/killmails/${date.slice(0, 4)}/killmails-${date}.tar.bz2`;
}

export async function openKillmailArchive(url: string): Promise<Readable | null> {
  const response = await fetch(url, { headers: { 'User-Agent': ESI_USER_AGENT } });
  if (response.status === 404) return null;
  if (!response.ok || !response.body) {
    throw new Error(`EVE Ref killmail archive fetch failed: HTTP ${response.status}`);
  }
  return pipeline(
    Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>),
    unbzip2Stream(),
    () => {}
  );
}

export async function readKillmailTar(
  tar: Readable,
  accept: (killmail: unknown) => boolean
): Promise<number> {
  let killmails = 0;
  let skipped = 0;
  const extract = tarExtract();
  pipeline(tar, extract as unknown as NodeJS.WritableStream, () => {});
  try {
    for await (const entry of extract) {
      if (!entry.header.name.endsWith('.json')) {
        entry.resume();
        continue;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of entry) chunks.push(chunk as Buffer);
      try {
        if (accept(JSON.parse(Buffer.concat(chunks).toString('utf8')))) killmails += 1;
      } catch {
        skipped += 1;
      }
    }
  } finally {
    tar.destroy();
  }
  if (skipped > 0) console.warn('Killmail archive skipped unreadable entries', { skipped });
  return killmails;
}
