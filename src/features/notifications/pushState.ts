import type { ChannelOffMap, ChannelOffReason } from './channelOff';
import type { PushFailure } from './pushFailure';

export type PushState =
  { kind: 'on' } | { kind: 'off'; reason: ChannelOffReason } | { kind: 'failed' };

export function devicePushState(
  channelOff: ChannelOffMap,
  pushFailure: PushFailure | null
): PushState {
  if (channelOff.browser !== null) return { kind: 'off', reason: channelOff.browser };
  return pushFailure === null ? { kind: 'on' } : { kind: 'failed' };
}
