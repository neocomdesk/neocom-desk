import { useState } from 'react';

export const COOLANT = 9832;
const PER_FACTORY = 120;
const P1_PER_UNIT = 8;
const P1_VOLUME = 0.19;
const P2_VOLUME = 0.75;
const P1_CAPACITY = 1920;
const SECOND_FACTORY_ISK = 178.6;

export interface Supply {
  planet: string;
  stopped?: boolean;
  have?: number;
  need?: number;
}

export function useScenario(initialPlanned = false) {
  const [goalText, setGoalText] = useState('240');
  const [planned, setPlanned] = useState(initialPlanned);
  const [days, setDays] = useState(1);
  const goal = Math.max(0, Math.floor(Number(goalText) || 0));
  const factories = planned && goal > PER_FACTORY ? 2 : 1;
  const made = Math.min(goal, factories * PER_FACTORY);
  const extra = Math.min(goal, 2 * PER_FACTORY) - PER_FACTORY;
  const inputsADay = made * P1_PER_UNIT;
  return {
    goal,
    goalText,
    setGoalText,
    planned,
    setPlanned,
    days,
    setDays,
    factories,
    made,
    canAdd: goal > PER_FACTORY,
    tooMuch: goal > 2 * PER_FACTORY,
    gain: `+${((SECOND_FACTORY_ISK * Math.max(0, extra)) / PER_FACTORY).toFixed(1)}K/day`,
    inputsADay,
    inputVolume: Math.round(inputsADay * days * P1_VOLUME),
    outputVolume: Math.round(made * days * P2_VOLUME),
    supply: {
      2390: { planet: 'Tanoo V', have: P1_CAPACITY, need: goal * P1_PER_UNIT },
      2268: { planet: 'Tanoo I', stopped: true },
      2309: { planet: 'Tanoo V' },
      3645: { planet: 'Tanoo I', stopped: true, have: P1_CAPACITY, need: goal * P1_PER_UNIT },
      [COOLANT]: { planet: 'Tanoo I', have: made, need: goal },
    } as Record<number, Supply>,
  };
}

export type Scenario = ReturnType<typeof useScenario>;

export const count = (value: number) => value.toLocaleString('en-US');
