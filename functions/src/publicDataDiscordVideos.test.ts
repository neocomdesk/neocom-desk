import { describe, expect, it, vi } from 'vitest';
import {
  DISCORD_VIDEOS_R2_KEY,
  postNewVideos,
  type PublicDiscordVideosDeps,
} from './publicDataDiscordVideos.js';

const WEBHOOK = 'https://discord.example/api/webhooks/1/secret-token';

interface Video {
  publishedAt: string;
  privacy?: string;
  live?: string;
}

function world(videos: Record<string, Video>, posted: string[] | null = null) {
  const state = { posted, sent: [] as string[], discordStatus: 200, accept: Infinity };
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host === 'discord.example') {
      if (state.discordStatus !== 200) return new Response('', { status: state.discordStatus });
      if (state.sent.length >= state.accept) return new Response('', { status: 500 });
      state.sent.push((JSON.parse(String(init?.body)) as { content: string }).content);
      return Response.json({ id: 'message' });
    }
    const path = url.pathname.split('/').pop();
    if (path === 'channels') {
      return Response.json({
        items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU123' } } }],
      });
    }
    if (path === 'playlistItems') {
      return Response.json({
        items: Object.keys(videos).map((videoId) => ({ contentDetails: { videoId } })),
      });
    }
    const ids = (url.searchParams.get('id') ?? '').split(',');
    return Response.json({
      items: ids.flatMap((id) => {
        const video = videos[id];
        if (!video) return [];
        return [
          {
            id,
            snippet: {
              publishedAt: video.publishedAt,
              liveBroadcastContent: video.live ?? 'none',
            },
            status: { privacyStatus: video.privacy ?? 'public' },
          },
        ];
      }),
    });
  }) as typeof fetch;
  const deps: PublicDiscordVideosDeps = {
    apiKey: 'key',
    webhookUrl: WEBHOOK,
    fetchImpl,
    get: async (key) =>
      key === DISCORD_VIDEOS_R2_KEY && state.posted ? { posted: state.posted } : null,
    put: async (_key, body) => {
      state.posted = (JSON.parse(String(body)) as { posted: string[] }).posted;
    },
  };
  return { state, deps };
}

const link = (id: string) => `https://www.youtube.com/watch?v=${id}`;

describe('postNewVideos', () => {
  it('records the back catalogue on the first run without posting it', async () => {
    const { state, deps } = world({ old: { publishedAt: '2026-01-01T00:00:00Z' } });
    await postNewVideos(deps);
    expect(state.sent).toEqual([]);
    expect(state.posted).toEqual(['old']);
  });

  it('posts new videos oldest first, once each', async () => {
    const { state, deps } = world(
      {
        newer: { publishedAt: '2026-03-02T00:00:00Z' },
        older: { publishedAt: '2026-03-01T00:00:00Z' },
        seen: { publishedAt: '2026-01-01T00:00:00Z' },
      },
      ['seen']
    );
    await postNewVideos(deps);
    await postNewVideos(deps);
    expect(state.sent).toEqual([link('older'), link('newer')]);
  });

  it('holds a stream until it has ended', async () => {
    const stream: Video = { publishedAt: '2026-03-01T00:00:00Z', live: 'upcoming' };
    const { state, deps } = world({ stream }, []);
    await postNewVideos(deps);
    stream.live = 'live';
    await postNewVideos(deps);
    expect(state.sent).toEqual([]);
    stream.live = 'none';
    await postNewVideos(deps);
    expect(state.sent).toEqual([link('stream')]);
  });

  it('skips a video that is not public', async () => {
    const { state, deps } = world(
      { hidden: { publishedAt: '2026-03-01T00:00:00Z', privacy: 'unlisted' } },
      []
    );
    await postNewVideos(deps);
    expect(state.sent).toEqual([]);
    expect(state.posted).toEqual([]);
  });

  it('retries a video Discord refused, without naming the webhook', async () => {
    const { state, deps } = world({ fresh: { publishedAt: '2026-03-01T00:00:00Z' } }, []);
    state.discordStatus = 429;
    await expect(postNewVideos(deps)).rejects.toThrow('Discord videos: webhook returned 429');
    expect(state.posted).toEqual([]);
    state.discordStatus = 200;
    await postNewVideos(deps);
    expect(state.sent).toEqual([link('fresh')]);
  });

  it('keeps what was sent when a later send fails', async () => {
    const { state, deps } = world(
      {
        first: { publishedAt: '2026-03-01T00:00:00Z' },
        second: { publishedAt: '2026-03-02T00:00:00Z' },
      },
      []
    );
    state.accept = 1;
    await expect(postNewVideos(deps)).rejects.toThrow('webhook returned 500');
    expect(state.posted).toEqual(['first']);
  });

  it('keeps the webhook out of a network error', async () => {
    const { deps } = world({ fresh: { publishedAt: '2026-03-01T00:00:00Z' } }, []);
    const youtube = deps.fetchImpl as typeof fetch;
    deps.fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).startsWith(WEBHOOK)) throw new Error(`connect failed: ${WEBHOOK}`);
      return youtube(input, init);
    }) as typeof fetch;
    await expect(postNewVideos(deps)).rejects.toThrow(/^Discord videos: webhook request failed$/);
  });

  it('posts nothing when the posted list cannot be read', async () => {
    const { state, deps } = world({ fresh: { publishedAt: '2026-03-01T00:00:00Z' } });
    deps.get = vi.fn().mockRejectedValue(new Error('R2 GET failed: 500'));
    await expect(postNewVideos(deps)).rejects.toThrow('R2 GET failed: 500');
    expect(state.sent).toEqual([]);
    expect(state.posted).toBeNull();
  });
});
