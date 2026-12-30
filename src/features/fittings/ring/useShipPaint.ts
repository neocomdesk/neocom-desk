import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { DesignReport, ShipView, SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';
import type { ParagonDesign } from '../paragonHub';

interface Paint {
  typeId: number;
  skin: number | null;
  design: ParagonDesign | null;
}

const UNAVAILABLE: DesignReport = { result: 'refused', reason: 'unavailable' };

const skinKey = (typeId: number) => `shipSkin.${typeId}`;

function readSkin(typeId: number): number | null {
  const id = Number(readLocal(skinKey(typeId)) ?? NaN);
  return Number.isSafeInteger(id) ? id : null;
}

export function useShipPaint(
  typeId: number,
  skins: readonly SkinChoice[],
  ship: RefObject<ShipView | null>
) {
  const [picked, setPicked] = useState<Paint | null>(null);
  const pickedNow = useRef(picked);
  const [wearing, setWearing] = useState(false);
  const [report, setReport] = useState<DesignReport | null>(null);
  const wearRequest = useRef(0);

  const track = useCallback((worn: Promise<DesignReport | null | void>) => {
    const token = ++wearRequest.current;
    const settle = (next: DesignReport | null) => {
      if (token !== wearRequest.current) return;
      setWearing(false);
      setReport(next);
    };
    setWearing(true);
    setReport(null);
    worn.then(
      (next) => settle(next ?? null),
      () => settle(UNAVAILABLE)
    );
  }, []);

  const remember = (paint: Paint) => {
    pickedNow.current = paint;
    setPicked(paint);
  };

  useEffect(
    () => () => {
      wearRequest.current += 1;
      setWearing(false);
      setReport(null);
      if (!pickedNow.current?.design) return;
      pickedNow.current = { ...pickedNow.current, design: null };
      setPicked(pickedNow.current);
    },
    [typeId]
  );

  const paintNow = useCallback(
    (): Paint =>
      pickedNow.current?.typeId === typeId
        ? pickedNow.current
        : { typeId, skin: readSkin(typeId), design: null },
    [typeId]
  );

  const catchUp = useCallback(
    (shown: ShipView, sent: Paint) => {
      const { skin, design } = paintNow();
      if (skin !== sent.skin || design !== sent.design)
        track(design ? shown.setDesign(design.design) : shown.setSkin(skin));
      else if (design) track(shown.designReport());
    },
    [paintNow, track]
  );

  const mine = picked?.typeId === typeId ? picked : null;
  const wanted = mine ? mine.skin : readSkin(typeId);
  const skin = skins.some((choice) => choice.materialSetId === wanted) ? wanted : null;

  return {
    skin,
    design: mine?.design ?? null,
    report,
    wearing,
    paintNow,
    catchUp,
    pickSkin: (materialSetId: number | null) => {
      remember({ typeId, skin: materialSetId, design: null });
      if (materialSetId === null) removeLocal(skinKey(typeId));
      else writeLocal(skinKey(typeId), String(materialSetId));
      if (ship.current) track(ship.current.setSkin(materialSetId));
    },
    previewDesign: (design: ParagonDesign | null) => {
      const saved = paintNow().skin;
      remember({ typeId, skin: saved, design });
      if (!ship.current) return;
      track(design ? ship.current.setDesign(design.design) : ship.current.setSkin(saved));
    },
  };
}
