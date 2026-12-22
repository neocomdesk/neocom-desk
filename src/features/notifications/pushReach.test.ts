import { beforeEach, describe, expect, it } from 'vitest';
import {
  recordProjectionUpload,
  recordServerSupport,
  useProjectionUploadedAt,
  useTestPushSupported,
} from './pushReach';

beforeEach(() => {
  useProjectionUploadedAt.setState({ value: 0, hydrated: true });
  useTestPushSupported.setState({ value: false, hydrated: true });
});

describe('recordProjectionUpload', () => {
  it('stamps only when every Character was registered', async () => {
    await recordProjectionUpload(null, 1, 5);
    await recordProjectionUpload({ registered: [1], rejected: [2] }, 2, 5);
    await recordProjectionUpload({ registered: [1], rejected: [] }, 2, 5);
    expect(useProjectionUploadedAt.getState().value).toBe(0);
    await recordProjectionUpload({ registered: [1, 2], rejected: [] }, 2, 5);
    expect(useProjectionUploadedAt.getState().value).toBe(5);
  });
});

describe('recordServerSupport', () => {
  it('follows what the server says, and keeps it when nothing was sent', async () => {
    await recordServerSupport({ testPush: true });
    await recordServerSupport(null);
    expect(useTestPushSupported.getState().value).toBe(true);
    await recordServerSupport({});
    expect(useTestPushSupported.getState().value).toBe(false);
  });
});
