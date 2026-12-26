import { describe, expect, it } from 'vitest';
import { classifyPilotPaste } from './parsePilotPaste';
import {
  buildDscanSnapshot,
  dscanSnapshotReuseKey,
  MAX_DSCAN_SNAPSHOT_CHARS,
  parseDscanSnapshot,
} from './dscanSnapshot';

const SCAN = '626\tMy Vexor\tVexor\t1,234 km\n11379\t\tHyperion\t-\n626\tOther\tVexor\t2 AU';

describe('dscan snapshot', () => {
  it('round-trips a scan to the same type ids the sender saw', () => {
    const built = buildDscanSnapshot({ scanText: SCAN, names: null });
    if (!built.ok) throw new Error('expected a snapshot');
    const stored = JSON.parse(JSON.stringify(built.value));
    const parsed = parseDscanSnapshot(stored);
    const sender = classifyPilotPaste(SCAN);
    if (sender?.kind !== 'dscan') throw new Error('expected a D-Scan');
    expect(parsed?.typeIds).toEqual(sender.typeIds);
    expect(parsed?.text).toBe(sender.text);
    expect(parsed?.rows).toEqual(sender.rows);
  });

  it('refuses text that is not a D-Scan', () => {
    expect(buildDscanSnapshot({ scanText: 'Alpha\nBeta', names: null })).toEqual({
      ok: false,
      reason: 'not-dscan',
    });
  });

  it('refuses a scan past the size cap', () => {
    const row = '626\tMy Vexor\tVexor\t1,234 km';
    const rows = Math.ceil(MAX_DSCAN_SNAPSHOT_CHARS / row.length) + 1;
    const big = Array.from({ length: rows }, () => row).join('\n');
    expect(buildDscanSnapshot({ scanText: big, names: null })).toEqual({
      ok: false,
      reason: 'too-large',
    });
  });

  it('reads a malformed or oversized payload as invalid', () => {
    expect(parseDscanSnapshot(null)).toBeNull();
    expect(parseDscanSnapshot({ v: 2, text: SCAN })).toBeNull();
    expect(parseDscanSnapshot({ v: 1, text: 'Alpha\nBeta' })).toBeNull();
    expect(
      parseDscanSnapshot({ v: 1, text: '626\tx\n'.repeat(MAX_DSCAN_SNAPSHOT_CHARS) })
    ).toBeNull();
  });

  it('keys the same scan to the same link', () => {
    const a = buildDscanSnapshot({ scanText: SCAN, names: null });
    const b = buildDscanSnapshot({ scanText: `${SCAN}\n`, names: null });
    if (!a.ok || !b.ok) throw new Error('expected snapshots');
    expect(dscanSnapshotReuseKey(a.value)).toBe(dscanSnapshotReuseKey(b.value));
  });

  it('carries Local names, paste times and the system, and reads them back', () => {
    const built = buildDscanSnapshot({
      scanText: SCAN,
      names: ['Vex Harrow', 'Ibo Kes'],
      overflow: 3,
      scanAt: 1000,
      localAt: 2000,
      systemId: 30002537,
    });
    if (!built.ok) throw new Error('expected a snapshot');
    expect(parseDscanSnapshot(JSON.parse(JSON.stringify(built.value)))).toMatchObject({
      names: ['Vex Harrow', 'Ibo Kes'],
      overflow: 3,
      scanAt: 1000,
      localAt: 2000,
      systemId: 30002537,
    });
  });

  it('shares a Local list alone with an empty scan text', () => {
    const built = buildDscanSnapshot({ scanText: null, names: ['Vex Harrow'] });
    if (!built.ok) throw new Error('expected a snapshot');
    expect(built.value).toEqual({ v: 1, text: '', names: ['Vex Harrow'] });
    expect(parseDscanSnapshot(built.value)?.rows).toEqual([]);
  });

  it('keeps a scan that a fleet filter cut to one ship', () => {
    const built = buildDscanSnapshot({ scanText: '626\tA\tVexor\t1 km', names: null });
    expect(built.ok && parseDscanSnapshot(built.value)?.rows).toHaveLength(1);
  });

  it('drops fields that are not what they claim to be', () => {
    const read = parseDscanSnapshot({
      v: 1,
      text: SCAN,
      names: ['Fine Name', '<script>', 7],
      scanAt: 'yesterday',
      systemId: -4,
    });
    expect(read).toMatchObject({ names: ['Fine Name'], scanAt: null, systemId: null });
  });
});

describe('an untrusted payload', () => {
  const now = 1_000_000_000_000;
  const read = (extra: object) =>
    parseDscanSnapshot({ v: 1, text: '', names: ['Vex', 'vex', 'Mira'], ...extra }, now);

  it('drops names that repeat', () => {
    expect(read({})?.names).toEqual(['Vex', 'Mira']);
  });

  it('drops impossible and future times, allowing a small clock skew', () => {
    expect(read({ localAt: 9e15 })?.localAt).toBeNull();
    expect(read({ localAt: now + 3_600_000 })?.localAt).toBeNull();
    expect(read({ localAt: now + 60_000 })?.localAt).toBe(now + 60_000);
  });

  it('caps the overflow count', () => {
    expect(read({ overflow: Number.MAX_SAFE_INTEGER })?.overflow).toBe(10_000);
  });
});
