import { useActiveCharacter } from '@/stores/activeCharacter';

export async function sendTestPush(): Promise<boolean> {
  const characterId = useActiveCharacter.getState().activeCharacterId;
  if (characterId === null) return false;
  try {
    const [{ callSignedIn }, { getDeviceId }] = await Promise.all([
      import('@/sync/signedInCallable'),
      import('@/sync/deviceId'),
    ]);
    await callSignedIn(characterId, 'sendTestPush', { deviceId: getDeviceId() });
    return true;
  } catch (err) {
    console.error('Test push failed', err);
    return false;
  }
}
