import {
  CACHE_NAME,
  CACHE_PREFIX,
  ENGINE_ASSET_URLS,
  SDE_URL,
  WASM_URL,
  cachedEngineAsset,
  isEngineAsset,
} from './dogmaEngineAssets';
import { dogmaEngineStatus, setDogmaEngineDownloadPct } from './dogmaEngineStatus';
import { createIdleGuard, drainBodyWithGuard, readBodyWithGuard } from '@/lib/idleTimeout';

export async function deleteStaleAssetCaches(): Promise<void> {
  try {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
        .map((name) => caches.delete(name))
    );
  } catch {}
}

async function fetchWithProgress(
  url: string,
  onProgress: (loadedBytes: number) => void
): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(url);
  if (cached && isEngineAsset(cached)) {
    const bytes = await cached.arrayBuffer();
    onProgress(bytes.byteLength);
    return bytes;
  }

  const guard = createIdleGuard();
  try {
    guard.arm();
    const response = await fetch(url, { signal: guard.signal });
    if (!isEngineAsset(response)) {
      throw new Error(
        `${url}: not the engine asset (${response.status}, ${response.headers.get('content-type') ?? 'no type'})`
      );
    }
    const stored = cache.put(url, response.clone());
    stored.catch(() => undefined);

    const bytes = await readBodyWithGuard(response, guard, onProgress);
    await stored;
    return bytes.buffer as ArrayBuffer;
  } finally {
    guard.clear();
  }
}

export interface DogmaEngineBytes {
  wasm: ArrayBuffer;
  sde: ArrayBuffer;
}

let downloading: Promise<DogmaEngineBytes> | null = null;

function downloadDogmaEngine(): Promise<DogmaEngineBytes> {
  downloading ??= fetchEngineBytes().catch((error: unknown) => {
    downloading = null;
    throw error;
  });
  return downloading;
}

export async function prefetchDogmaEngine(): Promise<void> {
  if (dogmaEngineStatus() === 'idle') await downloadDogmaEngine();
}

export async function takeDogmaEngineBytes(): Promise<DogmaEngineBytes> {
  const bytes = await downloadDogmaEngine();
  downloading = null;
  return bytes;
}

async function fetchEngineBytes(): Promise<DogmaEngineBytes> {
  await warming;
  let wasmLoaded = 0;
  let sdeLoaded = 0;
  const report = () =>
    setDogmaEngineDownloadPct(Math.round(((wasmLoaded + sdeLoaded) / __DOGMA_ASSET_BYTES__) * 100));
  const [wasm, sde] = await Promise.all([
    fetchWithProgress(WASM_URL, (loaded) => {
      wasmLoaded = loaded;
      report();
    }),
    fetchWithProgress(SDE_URL, (loaded) => {
      sdeLoaded = loaded;
      report();
    }),
  ]);
  return { wasm, sde };
}

export function warmDogmaEngineAssets(): Promise<void> {
  warming ??= fillEngineAssetCache().finally(() => {
    warming = null;
  });
  return warming;
}

let warming: Promise<void> | null = null;

async function fillEngineAssetCache(): Promise<void> {
  try {
    await downloading?.catch(() => {});
    const cache = await caches.open(CACHE_NAME);
    for (const url of ENGINE_ASSET_URLS) {
      if (await cachedEngineAsset(cache, url)) continue;
      const guard = createIdleGuard();
      try {
        guard.arm();
        const response = await fetch(url, { signal: guard.signal });
        if (!isEngineAsset(response)) return;
        await Promise.all([cache.put(url, response.clone()), drainBodyWithGuard(response, guard)]);
      } finally {
        guard.clear();
      }
    }
  } catch {}
}
