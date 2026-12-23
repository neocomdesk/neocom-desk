import { describe, expect, it } from 'vitest';
import { adviceBase } from '../planAdvice/base';
import { buildPlanAdvice } from '../planAdviceModel';
import { runningSetup } from './runningSetup';
import {
  AQUEOUS,
  COOLANT,
  ELECTROLYTES,
  GAS,
  HOST,
  WATER,
  gas,
  host,
  pi,
  planInput,
} from './planFixture.testutil';

const OTHER = 40000006;
const idle = (expiresInHours = 70) =>
  host({
    id: OTHER,
    type: 'oceanic',
    extracts: [AQUEOUS],
    makes: [
      [WATER, 1],
      [ELECTROLYTES, 2],
    ],
    expiresInHours,
  });

const setupOf = (input: ReturnType<typeof planInput>) =>
  runningSetup(adviceBase(input).built, input.snapshot.details, pi, input.snapshot.nowMs);

describe('a factory whose raw material is not extracted on its planet', () => {
  it('makes nothing, today or after a restart, and sends nothing', () => {
    for (const expiresInHours of [70, -3]) {
      const setup = setupOf(planInput([host(), idle(expiresInHours)]));
      expect(setup.makes.get(OTHER)).toEqual(new Set([WATER, AQUEOUS]));
      expect(setup.todayPerDay.get(OTHER)?.get(ELECTROLYTES) ?? 0).toBe(0);
      expect(setup.restartedPerDay.get(OTHER)?.get(ELECTROLYTES) ?? 0).toBe(0);
      expect(setup.transfers.filter((line) => line.typeId === ELECTROLYTES)).toEqual([]);
    }
  });

  it('is not named among what the planet makes now, but still counts as built', () => {
    const { colonies } = buildPlanAdvice(planInput([idle(), gas()]));
    const colony = colonies.find((each) => each.planetId === OTHER)!;
    expect(colony.sells).toEqual([WATER]);
    expect(colony.setup.factories).toContainEqual({ typeId: ELECTROLYTES, count: 2 });
  });

  it('leaves working and stopped colonies as they were', () => {
    const setup = setupOf(planInput([host({ expiresInHours: -3 }), gas()]));
    expect(setup.makes.get(HOST)).toEqual(new Set([WATER, COOLANT, AQUEOUS]));
    expect(setup.makes.get(GAS)?.has(ELECTROLYTES)).toBe(true);
    expect(setup.restartedPerDay.get(HOST)?.get(COOLANT)).toBeCloseTo(120, 6);
  });
});
