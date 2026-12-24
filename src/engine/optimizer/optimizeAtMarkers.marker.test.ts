import { describe, it, expect } from 'vitest';
import type { Attributes, EngineSkill, PlanStep } from '@/engine/types';
import { computeSchedule } from '@/engine/schedule';
import { optimizeAtMarkers } from './optimizeAtMarkers';

const skills = new Map<number, EngineSkill>([
  [1, { typeID: 1, name: 'A', rank: 1, primary: 'intelligence', secondary: 'memory', prereqs: [] }],
]);
const plain: Attributes = {
  intelligence: 20,
  memory: 20,
  perception: 20,
  willpower: 20,
  charisma: 19,
};
const steps: PlanStep[] = [1, 2, 3].map((level) => ({ skillTypeID: 1, level }));

describe('optimizeAtMarkers with a marker accelerator', () => {
  it('times the plan as computeSchedule does, carrying it past the next marker', () => {
    const setup = { ...plain, accelerator: { bonus: 10, days: 30 } };
    const startDate = new Date('2026-01-01T00:00:00Z');
    const result = optimizeAtMarkers(steps, skills, {
      markers: [1, 2],
      currentAttributes: plain,
      manualAttributes: [setup, plain],
    });
    const scheduled = computeSchedule(
      steps,
      {
        attributes: plain,
        startDate,
        segments: [
          { startIndex: 1, attributes: setup },
          { startIndex: 2, attributes: plain },
        ],
      },
      skills
    );
    expect(result.totalSeconds).toBeCloseTo(scheduled[2].cumulativeSeconds);
  });
});
