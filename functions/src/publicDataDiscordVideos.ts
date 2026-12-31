import { chunk } from './chunk.js';
import { postBody } from './discordFormat.js';
import { isRecord } from './guards.js';
import { createR2Get, createR2Put, r2ConfigFromEnv, type R2Get, type R2Put } from './r2Client.js';
import {
  YOUTUBE_CHANNEL_HANDLE,
  YOUTUBE_PAGE_SIZE,
  field,
  stringField,
  youtubeLister,
  type ListYouTube,
} from './youtubeApi.js';

export const DISCORD_VIDEOS_R2_KEY = 'discord-videos/posted.json';
const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

export interface PublicDiscordVideosDeps {
  get: R2Get;
  put: R2Put;
  apiKey: string;
  webhookUrl: string;
  fetchImpl?: typeof fetch;
}

async function listed(
  list: ListYouTube,
  path: string,
  params: Record<string, string>
): Promise<unknown[]> {
  const items = await list(path, params);
  if (!items) throw new Error(`Discord videos: YouTube ${path} request failed`);
  return items;
}

async function uploadIds(list: ListYouTube): Promise<string[]> {
  const channels = await listed(list, 'channels', {
    part: 'contentDetails',
    forHandle: YOUTUBE_CHANNEL_HANDLE,
  });
  const playlists = field(field(channels[0], 'contentDetails'), 'relatedPlaylists');
  const playlistId = stringField(playlists, 'uploads');
  if (!playlistId) throw new Error('Discord videos: channel has no uploads playlist');
  const entries = await listed(list, 'playlistItems', {
    part: 'contentDetails',
    playlistId,
    maxResults: String(YOUTUBE_PAGE_SIZE),
  });
  return entries
    .map((entry) => stringField(field(entry, 'contentDetails'), 'videoId'))
    .filter(Boolean);
}

async function finishedPublicIds(list: ListYouTube, ids: string[]): Promise<string[]> {
  const found: { id: string; publishedAt: string }[] = [];
  for (const batch of chunk(ids, YOUTUBE_PAGE_SIZE)) {
    const videos = await listed(list, 'videos', {
      part: 'snippet,status',
      id: batch.join(','),
    });
    for (const video of videos) {
      const snippet = field(video, 'snippet');
      if (field(field(video, 'status'), 'privacyStatus') !== 'public') continue;
      if (field(snippet, 'liveBroadcastContent') !== 'none') continue;
      found.push({
        id: stringField(video, 'id'),
        publishedAt: stringField(snippet, 'publishedAt'),
      });
    }
  }
  return found.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)).map(({ id }) => id);
}

function postedIds(state: unknown): string[] {
  const posted = isRecord(state) ? state.posted : undefined;
  if (!Array.isArray(posted) || !posted.every((id) => typeof id === 'string')) {
    throw new Error('Discord videos: posted list is malformed');
  }
  return posted;
}

async function send(fetchImpl: typeof fetch, webhookUrl: string, content: string): Promise<void> {
  const response = await fetchImpl(`${webhookUrl}?wait=true`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(postBody(content)),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => {
    throw new Error('Discord videos: webhook request failed');
  });
  if (!response.ok) throw new Error(`Discord videos: webhook returned ${response.status}`);
}

export async function postNewVideos(deps: PublicDiscordVideosDeps): Promise<number> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const list = youtubeLister(fetchImpl, deps.apiKey);
  const state = await deps.get(DISCORD_VIDEOS_R2_KEY);
  const posted = state === null ? [] : postedIds(state);
  const seen = new Set(posted);
  const ids = (await uploadIds(list)).filter((id) => !seen.has(id));
  const fresh = await finishedPublicIds(list, ids);
  const save = () => deps.put(DISCORD_VIDEOS_R2_KEY, JSON.stringify({ posted }), HEADERS);
  if (state === null) {
    posted.push(...fresh);
    await save();
    return 0;
  }
  for (const id of fresh) {
    await send(fetchImpl, deps.webhookUrl, `https://www.youtube.com/watch?v=${id}`);
    posted.push(id);
    await save();
  }
  return fresh.length;
}

export async function runPublicDiscordVideos(
  env: Record<string, string | undefined>
): Promise<void> {
  const apiKey = env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error('Discord videos: YOUTUBE_API_KEY is not set');
  const webhookUrl = env.DISCORD_YOUTUBE_WEBHOOK;
  if (!webhookUrl) throw new Error('Discord videos: DISCORD_YOUTUBE_WEBHOOK is not set');
  const config = r2ConfigFromEnv(env);
  const count = await postNewVideos({
    get: createR2Get(config),
    put: createR2Put(config),
    apiKey,
    webhookUrl,
  });
  console.log(`Discord videos: posted ${count}`);
}
