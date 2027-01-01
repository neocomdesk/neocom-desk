export interface CallerState {
  lastAt: number;
  windowStart: number;
  count: number;
}

export interface WindowLimit {
  gapMs: number;
  perWindow: number;
  windowMs: number;
}

export type LimitCheck =
  { ok: true; next: CallerState } | { ok: false; limitedFor: number; reason: 'gap' | 'window' };

export function checkWindowLimit(
  state: CallerState | null,
  now: number,
  { gapMs, perWindow, windowMs }: WindowLimit
): LimitCheck {
  const fresh = state === null || now - state.windowStart >= windowMs;
  const windowStart = fresh ? now : state.windowStart;
  const count = fresh ? 0 : state.count;
  if (state !== null && now - state.lastAt < gapMs) {
    return { ok: false, limitedFor: gapMs - (now - state.lastAt), reason: 'gap' };
  }
  if (count >= perWindow) {
    return { ok: false, limitedFor: windowStart + windowMs - now, reason: 'window' };
  }
  return { ok: true, next: { lastAt: now, windowStart, count: count + 1 } };
}
