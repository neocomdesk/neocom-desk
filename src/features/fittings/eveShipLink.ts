import { gunzipCapped } from '@/lib/gunzip';

const MAX_FIT_BYTES = 256 * 1024;

function gunzipBase64(encoded: string): Promise<string> {
  const binary = atob(encoded.replaceAll(' ', '+'));
  return gunzipCapped(
    Uint8Array.from(binary, (char) => char.charCodeAt(0)),
    MAX_FIT_BYTES
  );
}

export async function eveShipEft(link: string): Promise<string> {
  const split = link.indexOf(':');
  const version = link.slice(0, split);
  const payload = link.slice(split + 1);
  if (version === 'eft') return gunzipBase64(payload);
  const { loadDogmaEngine } = await import('./dogmaFittingEngine');
  const engine = await loadDogmaEngine();
  return version === 'esf1'
    ? engine.esfLinkToEft(payload)
    : engine.eveShipLinkToEft(version, await gunzipBase64(payload));
}
