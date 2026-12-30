import { useCallback, useState } from 'react';
import type { ModuleKind } from '@neocomdesk/eve-ship-hologram';
import { effectsTogether } from '@/engine/fittings/moduleEffects';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadHologram } from './hologramRuntime';

interface FittedModules {
  typeId: number;
  highSlotsKey: string;
  subsystemsKey: string;
  modulesKey: string;
}

export function useModuleEffects(
  { typeId, highSlotsKey, subsystemsKey, modulesKey }: FittedModules,
  listed: boolean
) {
  const [switchedOn, setSwitchedOn] = useState<readonly ModuleKind[]>([]);
  const load = useCallback(
    () =>
      loadHologram().then((hologram) =>
        hologram.modulesFor(typeId, {
          highSlots: JSON.parse(highSlotsKey),
          modules: JSON.parse(modulesKey),
          subsystems: JSON.parse(subsystemsKey),
        })
      ),
    [typeId, highSlotsKey, modulesKey, subsystemsKey]
  );
  const key = [typeId, highSlotsKey, modulesKey, subsystemsKey].join('|');
  const effects = useKeyedLoad(listed ? key : null, load).data ?? [];
  const reset = useCallback(() => setSwitchedOn([]), []);
  return {
    active: effectsTogether(effects.filter(({ kind }) => switchedOn.includes(kind))),
    controls: {
      list: effects.map((effect) => ({
        kind: effect.kind,
        typeId: effect.modules[0]!,
        on: switchedOn.includes(effect.kind),
      })),
      onToggle: (kind: ModuleKind, on: boolean) =>
        setSwitchedOn(on ? [...switchedOn, kind] : switchedOn.filter((other) => other !== kind)),
      onAllOff: reset,
    },
    reset,
  };
}
