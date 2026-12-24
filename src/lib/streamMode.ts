export const STREAM_MODE_PARAM = 'embed';

export const STREAM_MODE_ATTR = 'data-stream-mode';

export function isStreamMode(): boolean {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute(STREAM_MODE_ATTR);
}
