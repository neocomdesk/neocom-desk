import { useCallback, useState } from 'react';
import type { ModuleKind } from '@neocomdesk/eve-ship-hologram';
import {
  effectIsOn,
  previewedModules,
  type EffectPreview,
  type RunningModules,
} from '@/engine/fittings/moduleEffects';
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
  running: RunningModules,
  listed: boolean
) {
  const [preview, setPreview] = useState<EffectPreview<ModuleKind>>({});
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
  const highSlots: (number | null)[] = JSON.parse(highSlotsKey);
  const reset = useCallback(() => setPreview({}), []);
  return {
    active: previewedModules(effects, running, preview),
    controls: {
      list: effects.map((effect) => ({
        kind: effect.kind,
        typeId: effect.modules[0]!,
        on: effectIsOn(effect, running, preview, highSlots),
      })),
      onToggle: (kind: ModuleKind, on: boolean) => setPreview({ ...preview, [kind]: on }),
      onAllOff: () => setPreview(Object.fromEntries(effects.map(({ kind }) => [kind, false]))),
    },
    reset,
  };
}
