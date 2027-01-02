import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db, type BuildPlanRecord } from '@/db';
import type { BlueprintMap, TypeMap } from '@/sde/types';
import { createBuildPlanForJob } from './logProductionFromJob';
import {
  DEFAULT_FACILITY_DEFAULTS,
  FACILITY_DEFAULTS_SETTING_KEY,
  useFacilityDefaults,
} from './facilityDefaults';

const BLUEPRINTS: BlueprintMap = {
  '638': {
    name: 'Rifter Blueprint',
    time: 1200,
    materials: [{ typeID: 34, quantity: 100 }],
    products: [{ typeID: 587, quantity: 1 }],
    skills: [],
    activity: 'manufacturing',
  },
};
const TYPES: TypeMap = {
  '587': { name: 'Rifter', groupID: 25, volume: 27289 },
  '34': { name: 'Tritanium', groupID: 18, volume: 0.01 },
};

vi.mock('@/sde/loadSde', () => ({
  loadTypes: vi.fn(async () => TYPES),
  loadBlueprints: vi.fn(async () => BLUEPRINTS),
  loadPi: vi.fn(async () => ({ schematics: {}, raw: [] })),
}));

const CHAR_ID = 91;

function plan(overrides: Partial<BuildPlanRecord> = {}): BuildPlanRecord {
  return {
    id: crypto.randomUUID(),
    characterId: CHAR_ID,
    name: 'A plan',
    blueprintTypeID: 638,
    runs: 1,
    me: 0,
    te: 0,
    facility: 'npcStation',
    security: 'highsec',
    hubId: 'jita',
    updatedAt: Date.now(),
    ...overrides,
  };
}

beforeEach(async () => {
  await db.buildPlans.clear();
  await db.settings.clear();
  useFacilityDefaults.setState({ value: DEFAULT_FACILITY_DEFAULTS, hydrated: false });
});

describe('createBuildPlanForJob', () => {
  it('creates and persists a plan for the job’s blueprint, defaulted from scratch', async () => {
    const id = await createBuildPlanForJob(CHAR_ID, { blueprint_type_id: 638 });
    expect(id).not.toBeNull();
    const stored = await db.buildPlans.get(id!);
    expect(stored?.characterId).toBe(CHAR_ID);
    expect(stored?.blueprintTypeID).toBe(638);
    expect(stored?.name).toBe('Rifter');
  });

  it('starts at the remembered manufacturing location, not the last plan’s', async () => {
    await db.settings.put({
      key: FACILITY_DEFAULTS_SETTING_KEY,
      value: {
        facility: 'azbel',
        rigFit: ['none', 'none', 'none'],
        facilityTaxPct: null,
        buildSystemId: 30003888,
        buildSystemName: 'Badivefi',
        setOnPlanPage: true,
      },
    });
    await db.buildPlans.add(plan({ blueprintTypeID: 999, facility: 'raitaru', updatedAt: 100 }));
    const id = await createBuildPlanForJob(CHAR_ID, { blueprint_type_id: 638 });
    const stored = await db.buildPlans.get(id!);
    expect(stored?.facility).toBe('azbel');
    expect(stored?.buildSystemName).toBe('Badivefi');
  });

  it('inherits the hub from the character’s most recently updated plan', async () => {
    await db.buildPlans.add(
      plan({ blueprintTypeID: 999, facility: 'athanor', hubId: 'rens', updatedAt: 100 })
    );
    const id = await createBuildPlanForJob(CHAR_ID, { blueprint_type_id: 638 });
    const stored = await db.buildPlans.get(id!);
    expect(stored?.hubId).toBe('rens');
  });

  it('returns null for a blueprint the SDE catalog has no entry for', async () => {
    const id = await createBuildPlanForJob(CHAR_ID, { blueprint_type_id: 424242 });
    expect(id).toBeNull();
  });
});
