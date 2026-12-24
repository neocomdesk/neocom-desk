const realFetch = globalThis.fetch;

function urlOf(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : String(input);
}

const localFetch: typeof fetch = (input, init) => {
  const url = urlOf(input);
  if (!/^https?:\/\/(?!localhost\b|127\.0\.0\.1\b)/i.test(url)) return realFetch(input, init);
  const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  return Promise.reject(
    signal?.aborted ? signal.reason : new TypeError(`Tests may not use the network: ${url}`)
  );
};

export function blockNetwork(): void {
  if (globalThis.fetch === realFetch) globalThis.fetch = localFetch;
}
