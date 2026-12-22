import { describe, expect, it } from 'vitest';
import type { SkillQueueEntry } from '@/esi/endpoints';
import type { CorpBoardItem } from '@/engine/corp/board';
import { structureRows } from '@/features/corp/structures/structureRows';
import { structuresView } from '../../data/corpCards';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { industrySmart, type SmartJob } from './industrySmart';
import type { SlotRow } from './industryCharts';
import { planetarySmart, type SmartColony } from './planetarySmart';
import type { StockItemRow } from './stockCharts';
import { stockSmart } from './stockSmart';
import { structuresSmart } from './structuresSmart';
import { byNotTrainingFirst, queueFacts } from './trainingCharts';
import { queueSmart, rosterSmart } from './trainingSmart';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const iso = (hours: number) => new Date(NOW + hours * HOUR_MS).toISOString();
const names = (items: { name: string }[] | undefined) => items?.map((item) => item.name);

describe('training', () => {
  const entry = (skill: number, start: number, end: number): SkillQueueEntry => ({
    skill_id: skill,
    finished_level: 5,
    queue_position: skill,
    start_date: iso(start),
    finish_date: iso(end),
  });
  const facts = (key: string, name: string, queue: SkillQueueEntry[] | null) =>
    queueFacts({ key, name, queue }, NOW, (e) => `Skill ${e.skill_id}`);
  const roster = [
    facts('1', 'Kestrel', [entry(1, -6, 2), entry(2, 2, 84)]),
    facts('2', 'Orsa', []),
    facts('3', 'Tova', null),
    facts('4', 'Mira', [entry(3, -4, 8)]),
  ].sort(byNotTrainingFirst);

  it('leads with the pilot who is not training and says whose queue ends next', () => {
    const smart = rosterSmart(t, roster, NOW, true, [])!;
    expect(smart.lead).toMatchObject({
      name: 'Orsa',
      state: 'overview.widgets.training.notTraining',
      tone: 'warning',
      next: 'overview.widgets.training.across.shortest{"name":"Mira","duration":"8h 0m"}',
    });
    expect(names(smart.sections[0]!.items)).toEqual(['Orsa', 'Mira', 'Kestrel', 'Tova']);
  });

  it('gives the active skill its progress and what trains after it', () => {
    const kestrel = rosterSmart(t, roster, NOW, true, [])!.sections[0]!.items[2]!;
    expect(kestrel.value).toBe('3d 12h');
    expect(kestrel.bar?.share).toBeCloseTo(0.75);
    expect(kestrel.after).toBe('overview.widgets.training.smart.then{"skills":"Skill 2"}');
  });

  it('never calls an unreadable queue idle', () => {
    const tova = rosterSmart(t, roster, NOW, true, [])!.sections[0]!.items[3]!;
    expect(tova).toMatchObject({
      value: 'overview.widgets.training.smart.signIn',
      detail: 'overview.widgets.training.smart.queueUnknown',
      tone: 'clear',
    });
  });

  it('counts the idle pilots when there are several', () => {
    const smart = rosterSmart(t, [facts('1', 'A', []), facts('2', 'B', [])], NOW, true, [])!;
    expect(smart.lead.next).toBe('overview.widgets.training.smart.idleCount{"count":2}');
  });

  it('lists one pilot by skill, with the skill picture and the accelerator', () => {
    const smart = queueSmart(t, roster[2]!, NOW, true, 1, {
      label: 'Accelerator +6',
      expiresAt: NOW + HOUR_MS,
      severity: 'warning',
    });
    expect(smart.lead).toMatchObject({ name: 'Skill 1', state: '2h 0m' });
    expect(smart.sections[0]!.items.map((item) => item.picture)).toEqual([
      { kind: 'item', typeId: 1 },
      { kind: 'item', typeId: 2 },
    ]);
    expect(smart.figures?.items[0]).toEqual({
      label: 'Accelerator +6',
      value: '1h 0m',
      tone: 'warning',
    });
  });

  it('opens Show info for a skill in one queue', () => {
    const smart = queueSmart(t, roster[2]!, NOW, true, 1, null);
    expect(smart.sections[0]!.items[0]!.info).toEqual({ typeId: 1 });
  });

  it('never calls one unreadable queue idle', () => {
    const { lead } = queueSmart(t, facts('queue', 'Queue', null), NOW, true, 7, null);
    expect(lead).toMatchObject({
      name: 'overview.widgets.training.smart.queueUnknown',
      state: '—',
      tone: 'clear',
    });
  });

  it('says paused, not empty, when skills wait with no finish date', () => {
    const paused = facts('5', 'Ivo', [
      { skill_id: 9, finished_level: 5, queue_position: 0 } as SkillQueueEntry,
    ]);
    expect(queueSmart(t, paused, NOW, true, 7, null).lead.name).toBe(
      'overview.widgets.training.smart.queuePaused'
    );
    expect(rosterSmart(t, [paused], NOW, true, [])!.sections[0]!.items[0]!.detail).toBe(
      'overview.widgets.training.smart.queuePaused'
    );
  });

  it('says so when one pilot is not training', () => {
    const smart = queueSmart(t, facts('queue', 'Queue', []), NOW, true, 7, null);
    expect(smart.lead).toMatchObject({
      state: 'overview.widgets.training.notTraining',
      tone: 'warning',
      pictures: [{ kind: 'pilot', characterId: 7 }],
    });
    expect(smart.sections).toEqual([]);
  });
});

describe('planetary', () => {
  const colony = (planet: string, over: Partial<SmartColony> = {}): SmartColony => ({
    key: planet,
    planet,
    planetType: 'lava',
    ownerId: 1,
    ownerName: 'Kestrel',
    kind: 'running',
    expiryMs: NOW + 6 * HOUR_MS,
    severity: 'clear',
    spans: [{ startMs: NOW - 18 * HOUR_MS, endMs: NOW + 6 * HOUR_MS }],
    storage: { usedM3: 400, capacityM3: 1000 },
    to: `/pi/${planet}`,
    ...over,
  });

  it('shows the planet picture, time left in the program and storage', () => {
    const item = planetarySmart(t, [colony('Efa I')], NOW, false)!.sections[0]!.items[0]!;
    expect(item.picture).toEqual({ kind: 'planet', typeId: 2015, left: 0.25, idle: false });
    expect(item.facts).toEqual([
      'pi.planetType.lava',
      'overview.widgets.planetary.smart.full{"percent":40}',
    ]);
    expect(item.alert).toBeUndefined();
  });

  it('warns when storage is nearly full', () => {
    const full = colony('Efa I', { storage: { usedM3: 980, capacityM3: 1000 } });
    const item = planetarySmart(t, [full], NOW, false)!.sections[0]!.items[0]!;
    expect(item.alert).toBe('overview.widgets.planetary.smart.full{"percent":98}');
    expect(item.facts).toEqual(['pi.planetType.lava']);
  });

  it('rounds storage down like the other views, and warns only from 90%', () => {
    const near = colony('Efa I', { storage: { usedM3: 896, capacityM3: 1000 } });
    const item = planetarySmart(t, [near], NOW, false)!.sections[0]!.items[0]!;
    expect(item.alert).toBeUndefined();
    expect(item.detail).toBe('overview.widgets.planetary.smart.full{"percent":89}');
  });

  it('still draws a colony saved before its planet type and start were known', () => {
    const old = colony('Efa I', {
      planetType: undefined,
      storage: undefined,
      spans: [{ endMs: NOW + 6 * HOUR_MS }],
    });
    const item = planetarySmart(t, [old], NOW, false)!.sections[0]!.items[0]!;
    expect(item.picture).toEqual({
      kind: 'planet',
      typeId: undefined,
      left: undefined,
      idle: false,
    });
    expect(item.facts).toEqual([]);
  });

  it('leads with a stopped colony, then the next one to stop', () => {
    const stopped = colony('Efa I', { kind: 'expired', expiryMs: NOW - 1, severity: 'critical' });
    expect(planetarySmart(t, [stopped, colony('Efa II')], NOW, false)!.lead).toMatchObject({
      name: 'Efa I',
      state: 'overview.widgets.planetary.state.stopped',
      tone: 'critical',
      next: 'overview.widgets.industry.next{"name":"Efa II","duration":"6h 0m"}',
    });
  });

  it('groups by pilot only when several pilots have colonies', () => {
    const two = [colony('Efa I'), colony('Osmon I', { ownerId: 2, ownerName: 'Mira' })];
    const smart = planetarySmart(t, two, NOW, true)!;
    expect(smart.groups?.map((group) => group.title)).toEqual(['Kestrel', 'Mira']);
    expect(smart.sections[0]!.items[0]!.detail).toContain('Kestrel');
    expect(smart.lead.detail).toContain('Kestrel');
    expect(smart.groups![0]!.items[0]!.detail).not.toContain('Kestrel');
    expect(planetarySmart(t, [colony('Efa I')], NOW, false)!.groups).toBeUndefined();
  });
});

describe('industry', () => {
  const job = (key: string, over: Partial<SmartJob> = {}): SmartJob => ({
    key,
    label: `Job ${key}`,
    typeId: Number(key),
    pilot: undefined,
    done: false,
    tone: 'clear',
    when: '5h 0m',
    progress: 0.5,
    activity: 'Manufacturing',
    place: 'Jita',
    ...over,
  });
  const done = { done: true, when: 'Ready', tone: 'warning', progress: 1 } as const;
  const slots = [
    {
      row: {},
      free: 3,
      max: 6,
      pools: {
        manufacturing: { open: 1, max: 3 },
        science: { open: 2, max: 2 },
        reaction: { open: 0, max: 1 },
      },
    },
  ] as unknown as SlotRow[];

  it('leads with the jobs to deliver and splits them from the running ones', () => {
    const smart = industrySmart(t, [job('1', done), job('2', done), job('3')], slots)!;
    expect(smart.lead).toMatchObject({
      state: 'overview.board.jobsReady{"count":2}',
      tone: 'warning',
      next: 'overview.widgets.industry.next{"name":"Job 3","duration":"5h 0m"}',
    });
    expect(smart.sections.map((section) => names(section.items))).toEqual([
      ['Job 1', 'Job 2'],
      ['Job 3'],
    ]);
    expect(smart.figures?.items.map((figure) => figure.value)).toEqual([
      'overview.widgets.industry.smart.freeOf{"free":"1","max":"3"}',
      'overview.widgets.industry.smart.freeOf{"free":"2","max":"2"}',
      'overview.widgets.industry.smart.freeOf{"free":"0","max":"1"}',
    ]);
  });

  it('names the job when only one is ready', () => {
    expect(industrySmart(t, [job('1', done), job('3')], [])!.lead).toMatchObject({
      name: 'Job 1',
      state: 'Ready',
      detail: 'Manufacturing',
    });
  });

  it('leads with the next job to finish when none is ready', () => {
    const smart = industrySmart(t, [job('3')], [])!;
    expect(smart.lead).toMatchObject({ name: 'Job 3', state: '5h 0m' });
    expect(smart.figures).toBeUndefined();
  });

  it('puts jobs at a place it cannot name last', () => {
    const jobs = [job('1', { place: undefined }), job('2'), job('3', { place: 'Amarr' })];
    expect(industrySmart(t, jobs, [])!.groups?.map((group) => group.title)).toEqual([
      'Jita',
      'Amarr',
      'overview.widgets.industry.smart.otherPlaces',
    ]);
  });

  it('still says how many slots are free with no jobs', () => {
    expect(industrySmart(t, [], slots)!.lead.state).toBe(
      'overview.widgets.industry.slotsFree{"count":3}'
    );
    expect(industrySmart(t, [], [])).toBeUndefined();
  });
});

describe('stock', () => {
  const row = (name: string, over: Partial<StockItemRow> = {}): StockItemRow => ({
    key: name,
    listId: 'home',
    label: name,
    market: 'Home',
    fill: 0,
    shortfall: 0,
    typeId: 1,
    name,
    target: 10,
    listed: 10,
    fromHangar: 0,
    fromJobs: 0,
    toSource: 0,
    status: 'ok',
    ...over,
  });

  it('puts what to buy or build first and counts the rest', () => {
    const smart = stockSmart(t, [
      row('Listed'),
      row('Hangar', { listed: 4, fromHangar: 6 }),
      row('Depot', { listed: 6, toSource: 4 }),
      row('Drake', { listed: 0, toSource: 10, status: 'out' }),
    ])!;
    expect(names(smart.sections[0]!.items)).toEqual(['Drake', 'Depot', 'Hangar', 'Listed']);
    expect(smart.sections[0]!.items.map((item) => item.tone)).toEqual([
      'critical',
      'clear',
      'clear',
      'clear',
    ]);
    expect(smart.lead).toMatchObject({
      name: 'Drake',
      state: 'overview.widgets.stock.rowShort{"count":"10"}',
      next: 'overview.widgets.stock.smart.moreToSource{"count":1}',
    });
    expect(smart.groups).toBeUndefined();
  });

  it('asks only to list when the hangar covers the gap', () => {
    const smart = stockSmart(t, [row('Depot', { listed: 3, fromHangar: 7 })])!;
    expect(smart.lead).toMatchObject({
      state: 'overview.widgets.stock.smart.toList{"amount":"7"}',
      tone: 'clear',
      next: 'overview.widgets.stock.smart.nothingToSource',
    });
  });

  it('says every market is stocked, and groups several markets', () => {
    const smart = stockSmart(t, [row('A'), row('B', { listId: 'amarr', market: 'Amarr' })])!;
    expect(smart.lead.state).toBe('overview.board.stockAllStocked');
    expect(smart.groups?.map((group) => group.title)).toEqual(['Home', 'Amarr']);
  });
});

describe('structures', () => {
  const structure = (id: number, name: string, fuelDays: number | null, timerHours?: number) => ({
    structureId: id,
    name,
    typeId: 35832,
    fuelExpiresMs: fuelDays === null ? null : NOW + fuelDays * DAY_MS,
    state: timerHours === undefined ? 'shield_vulnerable' : 'armor_reinforce',
    stateTimerEndMs: timerHours === undefined ? null : NOW + timerHours * HOUR_MS,
    unanchorsAtMs: null,
    services: id === 3 ? [{ name: 'Market', state: 'offline' as const }] : [],
  });
  const smartOf = (list: ReturnType<typeof structure>[]) => {
    const items: CorpBoardItem[] = structuresView(
      { structures: list, structureCount: list.length, needsReauth: false, fetchedAt: null },
      NOW
    ).items!;
    return structuresSmart(
      t,
      structureRows(list, items).map((row) => ({
        row,
        system: row.source.name.split(' - ')[0],
        corp: undefined,
        to: `/s/${row.source.structureId}`,
      }))
    )!;
  };

  it('sorts by whichever ends first, the timer or the fuel', () => {
    const smart = smartOf([
      structure(1, 'Efa - Home', 26, 60),
      structure(2, 'Efa - Drill', 1.5),
      structure(3, 'Kador - Yard', 18),
      structure(4, 'Stain - Dry', null),
    ]);
    const { items } = smart.sections[0]!;
    expect(names(items)).toEqual(['Dry', 'Drill', 'Home', 'Yard']);
    expect(items[2]).toMatchObject({
      note: 'overview.widgets.structures.smart.armorTimer',
      value: '2d 12h',
    });
    expect(items[2]!.facts).toEqual([
      'Efa',
      'overview.widgets.structures.smart.fuelIn{"duration":"26d 0h"}',
    ]);
    expect(items[3]!.alert).toBe('overview.board.serviceOffline{"service":"Market"}');
    expect(smart.groups?.map((group) => group.title)).toEqual(['Stain', 'Efa', 'Kador']);
  });

  it('still shows the timer of a structure that has no fuel', () => {
    const smart = smartOf([structure(4, 'Stain - Dry', null, 9), structure(5, 'Efa - B', null)]);
    expect(smart.sections[0]!.items[0]!.alert).toBe(
      'overview.widgets.structures.smart.armorTimer 9h 0m'
    );
    expect(smart.lead.detail).toContain('armorTimer 9h 0m');
    expect(smart.lead.next).not.toContain('fuelIn');
  });

  it('says no timer runs when nothing is urgent', () => {
    expect(
      smartOf([structure(1, 'Efa - Home', 26), structure(2, 'Efa - B', 40)]).lead
    ).toMatchObject({ name: 'Home', next: 'overview.widgets.structures.smart.noTimers' });
  });
});
