import { describe, expect, it } from 'vitest';
import {
  newStructureAlerts,
  parseStructureAlert,
  parseStructureAlertKey,
  structureAlertKey,
  structureAlertMessage,
  timerReminderMessage,
} from './discordStructureFeed.js';

const APP_URL = 'https://neocomdesk.com';
const AT = '2026-12-20T12:00:00Z';
const note = (id: number, type: string, text: string) => ({
  notification_id: id,
  type,
  timestamp: AT,
  text,
});
const ATTACK =
  'allianceID: null\narmorPercentage: 100.0\nhullPercentage: 100.0\nshieldPercentage: 41.7\nsolarsystemID: 30000142\nstructureID: &id001 1022000000001\nstructureShowInfoData:\n- showinfo\n- 35832\n- *id001\nstructureTypeID: 35832\n';
const SHIELDS =
  'solarsystemID: 30000142\nstructureID: &id001 1022000000001\nstructureShowInfoData:\n- showinfo\n- 35832\n- *id001\ntimeLeft: 864000000000\ntimestamp: 1\nvulnerableTime: 9000000000\n';
const NAMES = { type: 'Astrahus', system: 'Jita' };

describe('structure alerts', () => {
  it('reads an attack with its percentages', () => {
    const alert = parseStructureAlert(note(1, 'StructureUnderAttack', ATTACK));
    expect(alert).toMatchObject({
      kind: 'attack',
      structureId: 1022000000001,
      structureTypeId: 35832,
      systemId: 30000142,
      shield: 42,
      armor: 100,
      timerEndMs: null,
    });
  });

  it('turns a reinforcement into a timer end and takes the type from the show-info list', () => {
    const alert = parseStructureAlert(note(2, 'StructureLostShields', SHIELDS));
    expect(alert?.structureTypeId).toBe(35832);
    expect(alert?.timerEndMs).toBe(Date.parse(AT) + 86_400_000);
  });

  it('ignores other types, missing ids and absurd timers', () => {
    expect(parseStructureAlert(note(3, 'CorpAppNewMsg', ATTACK))).toBeNull();
    expect(parseStructureAlert(note(4, 'StructureFuelAlert', 'solarsystemID: 1\n'))).toBeNull();
    const huge = SHIELDS.replace('864000000000', '99999999999999999');
    expect(parseStructureAlert(note(5, 'StructureLostArmor', huge))?.timerEndMs).toBeNull();
  });

  it('maps fuel and power notifications', () => {
    const kinds = ['StructureFuelAlert', 'StructureServicesOffline', 'StructureWentLowPower'].map(
      (t) => parseStructureAlert(note(1, t, ATTACK))?.kind
    );
    expect(kinds).toEqual(['fuelLow', 'fuelOut', 'lowPower']);
  });

  it('keeps only new alerts after the high water mark and enable time', () => {
    const list = [note(5, 'StructureUnderAttack', ATTACK), note(9, 'StructureUnderAttack', ATTACK)];
    expect(newStructureAlerts(list, 6, 0)).toHaveLength(1);
    expect(newStructureAlerts(list, null, 0)).toEqual([]);
    expect(newStructureAlerts(list, 0, Date.parse(AT))).toEqual([]);
  });

  it('keys the same alert identically for every officer', () => {
    const a = parseStructureAlert(note(1, 'StructureUnderAttack', ATTACK));
    const b = parseStructureAlert(note(99, 'StructureUnderAttack', ATTACK));
    expect(structureAlertKey(a!)).toBe(structureAlertKey(b!));
  });

  it('collapses repeated attack notifications within ten minutes', () => {
    const a = parseStructureAlert(note(1, 'StructureUnderAttack', ATTACK))!;
    const b = { ...a, atMs: a.atMs + 60_000 };
    expect(structureAlertKey(a)).toBe(structureAlertKey(b));
    expect(structureAlertKey({ ...a, atMs: a.atMs + 20 * 60_000 })).not.toBe(structureAlertKey(a));
  });

  it('words the post with a link and no unsafe text', () => {
    const alert = parseStructureAlert(note(1, 'StructureUnderAttack', ATTACK))!;
    const text = structureAlertMessage(
      alert,
      { type: '@everyone Astrahus', system: 'Jita' },
      APP_URL
    );
    expect(text).toContain('under attack');
    expect(text).toContain('Shield 42%, armor 100%, hull 100%.');
    expect(text).not.toContain('@');
    expect(text).toContain(`${APP_URL}/corp/structures`);
  });

  it('writes reminders with a Discord timestamp', () => {
    const text = timerReminderMessage(Date.parse(AT), NAMES, APP_URL);
    expect(text).toContain(`<t:${Date.parse(AT) / 1000}:R>`);
    expect(text).toContain('Astrahus in Jita');
  });

  it('reads a structure alert key back to its kind and structure', () => {
    const alert = parseStructureAlert({
      notification_id: 1,
      type: 'StructureFuelAlert',
      timestamp: AT,
      text: 'solarsystemID: 30000142\nstructureID: 1022000000001\nstructureTypeID: 35832\n',
    })!;
    expect(parseStructureAlertKey(structureAlertKey(alert))).toEqual({
      kind: 'fuelLow',
      structureId: 1022000000001,
    });
    expect(parseStructureAlertKey('str-unknown-1-2')).toBeNull();
    expect(parseStructureAlertKey('timer-1_2')).toBeNull();
  });
});
