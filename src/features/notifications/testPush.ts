import { useActiveCharacter } from '@/stores/activeCharacter';

export type TestPushOutcome = 'sent' | 'tooSoon' | 'failed';

export async function sendTestPush(): Promise<TestPushOutcome> {
  const characterId = useActiveCharacter.getState().activeCharacterId;
  if (characterId === null) return 'failed';
  try {
    const [{ callSignedIn }, { getDeviceId }] = await Promise.all([
      import('@/sync/signedInCallable'),
      import('@/sync/deviceId'),
    ]);
    await callSignedIn(characterId, 'sendTestPush', { deviceId: getDeviceId() });
    return 'sent';
  } catch (err) {
    console.error('Test push failed', err);
    const code = (err as { code?: unknown } | null)?.code;
    return code === 'functions/resource-exhausted' ? 'tooSoon' : 'failed';
  }
}
