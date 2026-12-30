import { useState } from 'react';
import { readShipLook, saveShipLook, UNCHANGED_LOOK, type ShipLook } from './shipLook';

export function useShipLook(typeId: number) {
  const [picked, setPicked] = useState(() => ({ typeId, look: readShipLook(typeId) }));
  if (picked.typeId !== typeId) setPicked({ typeId, look: readShipLook(typeId) });
  const { look } = picked;
  const pick = (next: ShipLook) => {
    setPicked({ typeId, look: next });
    saveShipLook(typeId, next);
  };
  return {
    look,
    change: (part: Partial<ShipLook>) => pick({ ...look, ...part }),
    reset: () => pick(UNCHANGED_LOOK),
  };
}
