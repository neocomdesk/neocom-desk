import { describe, expect, it } from 'vitest';
import { NO_CHANNEL_OFF } from './channelOff';
import { devicePushState } from './pushState';

const FAILURE = { reason: 'network' as const, at: 1 };

describe('devicePushState', () => {
  it('is on only when the device channel is open and nothing failed', () => {
    expect(devicePushState(NO_CHANNEL_OFF, null)).toEqual({ kind: 'on' });
    expect(devicePushState(NO_CHANNEL_OFF, FAILURE)).toEqual({ kind: 'failed' });
    expect(devicePushState({ browser: 'deviceToggleOff', feed: null }, FAILURE)).toEqual({
      kind: 'off',
      reason: 'deviceToggleOff',
    });
  });
});
