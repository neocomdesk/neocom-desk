import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyDiscordSignature } from './discordSignature.js';

function keys() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const der = publicKey.export({ format: 'der', type: 'spki' });
  return { privateKey, publicKeyHex: der.subarray(der.length - 32).toString('hex') };
}

const signed = (
  privateKey: ReturnType<typeof keys>['privateKey'],
  timestamp: string,
  body: string
) => sign(null, Buffer.from(timestamp + body), privateKey).toString('hex');

describe('verifyDiscordSignature', () => {
  it('accepts a signature over timestamp + body', () => {
    const { privateKey, publicKeyHex } = keys();
    const body = '{"type":1}';
    expect(
      verifyDiscordSignature(
        publicKeyHex,
        '1700000000',
        body,
        signed(privateKey, '1700000000', body)
      )
    ).toBe(true);
  });

  it('rejects a changed body or timestamp', () => {
    const { privateKey, publicKeyHex } = keys();
    const sig = signed(privateKey, '1', '{"type":1}');
    expect(verifyDiscordSignature(publicKeyHex, '1', '{"type":2}', sig)).toBe(false);
    expect(verifyDiscordSignature(publicKeyHex, '2', '{"type":1}', sig)).toBe(false);
  });

  it('rejects another app’s key', () => {
    const a = keys();
    const b = keys();
    expect(verifyDiscordSignature(b.publicKeyHex, '1', 'x', signed(a.privateKey, '1', 'x'))).toBe(
      false
    );
  });

  it('rejects malformed hex without throwing', () => {
    const { publicKeyHex } = keys();
    expect(verifyDiscordSignature(publicKeyHex, '1', 'x', 'zz')).toBe(false);
    expect(verifyDiscordSignature('abcd', '1', 'x', 'ab'.repeat(64))).toBe(false);
    expect(verifyDiscordSignature(publicKeyHex, '1', 'x', '')).toBe(false);
  });
});
