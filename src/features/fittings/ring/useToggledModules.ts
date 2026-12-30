import { useEffect, useRef, useState } from 'react';
import {
  runningModules,
  sinceSeen,
  stillActive,
  type PlacedModule,
  type RunningModules,
} from '@/engine/fittings/moduleEffects';

interface Play extends PlacedModule {
  run: number;
}

interface ToggledModules {
  active: readonly PlacedModule[];
  edited: boolean;
  settled: boolean;
  secondsOf: (typeId: number) => number;
}

export function useToggledModules({
  active,
  edited,
  settled,
  secondsOf,
}: ToggledModules): RunningModules {
  const key = JSON.stringify([active, edited, settled]);
  const [state, setState] = useState({ key, seen: active, plays: [] as Play[], runs: 0 });
  if (state.key !== key) {
    if (edited) {
      const { known, started } = sinceSeen(state.seen, active);
      const starting = settled ? started : [];
      setState({
        key,
        seen: settled ? active : known,
        plays: [
          ...stillActive(state.plays, active),
          ...starting.map((module, i) => ({ ...module, run: state.runs + i })),
        ],
        runs: state.runs + starting.length,
      });
    } else setState({ ...state, key, seen: active, plays: [] });
  }

  const { plays } = state;
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const known = timers.current;
    for (const [run, timer] of known)
      if (!plays.some((play) => play.run === run)) {
        clearTimeout(timer);
        known.delete(run);
      }
    for (const { run, typeId } of plays)
      if (!known.has(run))
        known.set(
          run,
          setTimeout(
            () =>
              setState((now) => ({ ...now, plays: now.plays.filter((play) => play.run !== run) })),
            secondsOf(typeId) * 1000
          )
        );
  }, [plays, secondsOf]);
  useEffect(() => {
    const known = timers.current;
    return () => {
      known.forEach((timer) => clearTimeout(timer));
      known.clear();
    };
  }, []);

  return runningModules(plays);
}
