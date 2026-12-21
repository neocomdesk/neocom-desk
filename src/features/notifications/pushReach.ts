import { createLocalSetting } from '@/lib/useLocalSetting';

export const useProjectionUploadedAt = createLocalSetting<number>({
  key: 'notifications.projectionUploadedAt',
  defaultValue: 0,
  internal: true,
});

export const useTestPushSupported = createLocalSetting<boolean>({
  key: 'notifications.testPushSupported',
  defaultValue: false,
  internal: true,
});

export function recordProjectionUpload(
  result: { registered: readonly number[]; rejected: readonly number[] } | null,
  characterCount: number,
  now = Date.now()
): Promise<void> {
  if (result === null || result.rejected.length > 0) return Promise.resolve();
  if (result.registered.length < characterCount) return Promise.resolve();
  return useProjectionUploadedAt.getState().setValue(now);
}

export function recordTestPushSupport(result: { testPush?: boolean } | null): Promise<void> {
  if (result === null) return Promise.resolve();
  return useTestPushSupported.getState().setValue(result.testPush === true);
}
