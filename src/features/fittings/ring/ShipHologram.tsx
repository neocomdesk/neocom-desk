import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { IconButton, Modal } from '@/components/ui';
import { Download, Fullscreen, ShipSkin, Warp } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { downloadBlob, safeFileName } from '@/lib/download';
import { OutcomeNote } from '@/components/OutcomeNote';
import { useMediaQuery, usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';
import type { ModuleKind, ShipView } from '@neocomdesk/eve-ship-hologram';
import { loadHologram, loadShipLookScale } from './hologramRuntime';
import {
  drawnStances,
  type DrawnStance,
  type TacticalModeKind,
} from '@/engine/fittings/tacticalModes';
import {
  effectIsOn,
  previewedModules,
  type EffectPreview,
  type RunningModules,
} from '@/engine/fittings/moduleEffects';
import { siegeKind } from '@/engine/fittings/siege';
import type { FittingModule } from '@/engine/fittings/types';
import { MAX_SLOTS_PER_CATEGORY } from '@/engine/fittings/fittingShare';
import { ShipRender } from './Readout';
import { ShipAppearancePanel, type AppearanceSection } from './ShipAppearancePanel';
import { ShipViewControls } from './ShipViewControls';
import { useShipBackground } from './useShipBackground';
import { useShipEmblems } from './useShipEmblems';
import { useShipLook } from './useShipLook';

type Status = 'loading' | 'shown' | 'failed';

const skinKey = (typeId: number) => `shipSkin.${typeId}`;

function readSkin(typeId: number): number | null {
  const id = Number(readLocal(skinKey(typeId)) ?? NaN);
  return Number.isSafeInteger(id) ? id : null;
}

const SHORT_VIEW_QUERY = '(max-height: 34rem)';
const SIDE_PANEL_WIDTH = '25rem';
const DRAWER_INITIAL_PX = 300;

const CONTROLS_CLASS =
  'flex gap-1 opacity-0 motion-safe:transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 [@media(hover:none)]:opacity-100';

const highSlotTypes = (modules: readonly FittingModule[]) => {
  const slots: (number | null)[] = [];
  for (const { slot, slotIndex, typeId } of modules)
    if (slot === 'high' && slotIndex < MAX_SLOTS_PER_CATEGORY) slots[slotIndex] = typeId;
  return Array.from(slots, (typeId) => typeId ?? null);
};

const subsystemTypes = (modules: readonly FittingModule[]) =>
  modules.filter(({ slot }) => slot === 'subsystem').map(({ typeId }) => typeId);

const NOTHING_RUNNING: RunningModules = { highSlots: [], modules: [] };

const NO_CHOICES = { canWarp: false, skins: [], canSiege: false, hasDirt: false, lookScale: null };

type Pose = 'rest' | 'warp' | 'siege';

function applyPose(ship: ShipView, from: Pose, to: Pose, animate: boolean) {
  if (from === 'warp' && to !== 'warp') ship.setWarp(false, animate);
  if (to === 'warp') ship.setWarp(true, animate);
  else if (to === 'siege') ship.setSiege(true, animate);
  else if (from === 'siege') ship.setSiege(false, animate);
}

export function ShipHologram({
  typeId,
  name,
  compact = false,
  padding = 0,
  controlsBottom = '6%',
  stance,
  siege = false,
  siegeFitted = false,
  hullGroup,
  modules = [],
  running = NOTHING_RUNNING,
}: {
  typeId: number;
  name: string;
  compact?: boolean;
  padding?: number;
  controlsBottom?: string;
  stance?: TacticalModeKind;
  siege?: boolean;
  siegeFitted?: boolean;
  hullGroup?: number;
  modules?: readonly FittingModule[];
  running?: RunningModules;
}) {
  const { t } = useTranslation();
  const holder = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [fullHost, setFullHost] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const shownShip = useRef<ShipView | null>(null);
  const expandedNow = useRef(false);
  const [previewStance, setPreviewStance] = useState<DrawnStance | null>(null);
  const [previewSiege, setPreviewSiege] = useState<boolean | null>(null);
  const [previewEffects, setPreviewEffects] = useState<EffectPreview<ModuleKind>>({});
  const shownStance = previewStance ?? stance;
  const shownSiege = previewSiege ?? siege;
  const stanceNow = useRef(shownStance);
  const highSlotsKey = JSON.stringify(highSlotTypes(modules));
  const highSlotsNow = useRef<(number | null)[]>(JSON.parse(highSlotsKey));
  const subsystemsKey = JSON.stringify(subsystemTypes(modules));
  const subsystemsNow = useRef<number[]>(JSON.parse(subsystemsKey));
  const [warp, setWarp] = useState(false);
  const [seenSiege, setSeenSiege] = useState(siege);
  if (seenSiege !== siege) {
    setSeenSiege(siege);
    if (siege) setWarp(false);
  }
  const pose: Pose = warp ? 'warp' : shownSiege ? 'siege' : 'rest';
  const [picked, setPicked] = useState<{ typeId: number; skin: number | null } | null>(null);
  const pickedNow = useRef(picked);
  const [panel, setPanel] = useState<AppearanceSection | null>(null);
  const appearanceOpen = panel !== null;
  const [drawerHeight, setDrawerHeight] = useState(DRAWER_INITIAL_PX);
  const [wearing, setWearing] = useState(false);
  const wearRequest = useRef(0);
  const phone = useIsPhone();
  const short = useMediaQuery(SHORT_VIEW_QUERY);
  const [seenPhone, setSeenPhone] = useState(phone);
  if (seenPhone !== phone) {
    setSeenPhone(phone);
    setPanel(null);
  }
  const { background, pick: pickBackground, ready: backgroundReady } = useShipBackground(typeId);
  const [pngFailed, setPngFailed] = useState(false);
  const backgroundNow = useRef(background);
  const poseNow = useRef(pose);
  const reducedMotion = usePrefersReducedMotion();
  const animate = useRef(!reducedMotion);
  useEffect(() => {
    animate.current = !reducedMotion;
  }, [reducedMotion]);
  const [status, setStatus] = useState<Status>(
    typeof WebGL2RenderingContext === 'undefined' ? 'failed' : 'loading'
  );
  const unavailable = status === 'failed';
  const logos = useShipEmblems(typeId, unavailable, appearanceOpen);
  const emblemsKey = JSON.stringify(logos.emblems);
  const emblemsNow = useRef(logos.emblems);
  const loadChoices = useCallback(
    () =>
      loadHologram().then((hologram) =>
        Promise.all([
          hologram.hasWarp(typeId).catch(() => false),
          hologram.skinsFor(typeId).catch(() => []),
          hologram.hasSiege(typeId).catch(() => false),
          hologram.hasDirt(typeId).catch(() => false),
          loadShipLookScale().catch(() => null),
        ]).then(([canWarp, skins, canSiege, hasDirt, lookScale]) => ({
          canWarp,
          skins,
          canSiege,
          hasDirt,
          lookScale,
        }))
      ),
    [typeId]
  );
  const choices = useKeyedLoad(unavailable ? null : String(typeId), loadChoices);
  const { canWarp, skins, canSiege, hasDirt, lookScale } = choices.data ?? NO_CHOICES;
  const stances = drawnStances(typeId);
  const wanted = picked?.typeId === typeId ? picked.skin : readSkin(typeId);
  const skin = skins.some((choice) => choice.materialSetId === wanted) ? wanted : null;
  const open = expanded && !unavailable;
  const fittedKey = JSON.stringify([...new Set(modules.map((module) => module.typeId))]);
  const loadEffects = useCallback(
    () =>
      loadHologram().then((hologram) =>
        hologram.modulesFor(typeId, {
          highSlots: JSON.parse(highSlotsKey),
          modules: JSON.parse(fittedKey),
          subsystems: JSON.parse(subsystemsKey),
        })
      ),
    [typeId, highSlotsKey, fittedKey, subsystemsKey]
  );
  const effectsKey = [typeId, highSlotsKey, fittedKey, subsystemsKey].join('|');
  const effects = useKeyedLoad(open ? effectsKey : null, loadEffects).data ?? [];
  const activeKey = JSON.stringify(previewedModules(effects, running, previewEffects));
  const activeNow = useRef<RunningModules>(JSON.parse(activeKey));
  const { look, change: changeLook, reset: resetLook } = useShipLook(typeId);
  const lookNow = useRef(look);

  useEffect(() => {
    stanceNow.current = shownStance;
    if (shownStance) shownShip.current?.setStance(shownStance, animate.current);
  }, [shownStance]);

  useEffect(() => {
    const slots: (number | null)[] = JSON.parse(highSlotsKey);
    highSlotsNow.current = slots;
    shownShip.current?.setHighSlots(slots);
  }, [highSlotsKey]);

  useEffect(() => {
    const ids: number[] = JSON.parse(subsystemsKey);
    subsystemsNow.current = ids;
    shownShip.current?.setSubsystems(ids);
  }, [subsystemsKey]);

  useEffect(() => {
    const active: RunningModules = JSON.parse(activeKey);
    activeNow.current = active;
    shownShip.current?.setActive(active, animate.current);
  }, [activeKey]);

  useEffect(() => {
    lookNow.current = look;
    shownShip.current?.setSun(look.sun);
    shownShip.current?.setDirt(look.dirt);
  }, [look]);

  useEffect(
    () => () => {
      if (poseNow.current === 'warp') poseNow.current = 'rest';
      setWarp(false);
      setPanel(null);
      setPreviewStance(null);
      setPreviewSiege(null);
      setPreviewEffects({});
    },
    [typeId]
  );

  useEffect(() => {
    backgroundNow.current = background;
    shownShip.current?.setBackground(background);
  }, [background]);

  useEffect(() => {
    const before = poseNow.current;
    poseNow.current = pose;
    if (pose === before) return;
    if (shownShip.current) applyPose(shownShip.current, before, pose, animate.current);
  }, [pose]);

  useEffect(() => {
    const emblems = JSON.parse(emblemsKey);
    emblemsNow.current = emblems;
    shownShip.current?.setEmblems(emblems);
  }, [emblemsKey]);

  useEffect(() => {
    const host = holder.current;
    if (!host || unavailable || !backgroundReady) return;
    const drawn = document.createElement('canvas');
    drawn.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
    host.append(drawn);
    setCanvas(drawn);
    const controller = new AbortController();
    const { signal } = controller;
    const sentHighSlots = highSlotsNow.current;
    const sentSubsystems = subsystemsNow.current;
    const sentActive = activeNow.current;
    const sentLook = lookNow.current;
    const sentBackground = backgroundNow.current;
    const sentPose = poseNow.current;
    const sentEmblems = emblemsNow.current;
    loadHologram()
      .then((hologram) =>
        hologram.show(drawn, typeId, {
          signal,
          stance: stanceNow.current,
          warp: sentPose === 'warp',
          siege: sentPose === 'siege',
          emblems: sentEmblems,
          highSlots: sentHighSlots,
          subsystems: sentSubsystems,
          active: sentActive,
          ...sentLook,
          animate: animate.current,
          glide: false,
          compact,
          padding,
          background: sentBackground,
          onLost: () => setStatus('failed'),
          skin: pickedNow.current?.typeId === typeId ? pickedNow.current.skin : readSkin(typeId),
        })
      )
      .then((shown) => {
        if (signal.aborted) return;
        shownShip.current = shown;
        setStatus('shown');
        if (stanceNow.current) shown.setStance(stanceNow.current, false);
        applyPose(shown, sentPose, poseNow.current, false);
        if (emblemsNow.current !== sentEmblems) shown.setEmblems(emblemsNow.current);
        if (highSlotsNow.current !== sentHighSlots) shown.setHighSlots(highSlotsNow.current);
        if (subsystemsNow.current !== sentSubsystems) shown.setSubsystems(subsystemsNow.current);
        if (activeNow.current !== sentActive) shown.setActive(activeNow.current, animate.current);
        if (lookNow.current !== sentLook) {
          shown.setSun(lookNow.current.sun);
          shown.setDirt(lookNow.current.dirt);
        }
        if (backgroundNow.current !== sentBackground) shown.setBackground(backgroundNow.current);
        if (expandedNow.current) shown.setExpanded(true);
      })
      .catch(() => {
        if (!signal.aborted) setStatus((now) => (now === 'shown' ? now : 'failed'));
      });
    return () => {
      controller.abort();
      shownShip.current = null;
      drawn.remove();
      setCanvas(null);
      setStatus((now) => (now === 'shown' ? 'loading' : now));
    };
  }, [typeId, unavailable, compact, backgroundReady, padding]);

  useEffect(() => {
    expandedNow.current = open;
    shownShip.current?.setExpanded(open);
    shownShip.current?.setPadding(open ? 0 : padding);
    const home = holder.current;
    if (!canvas || !home) return;
    if (open && fullHost) fullHost.append(canvas);
    else home.append(canvas);
  }, [canvas, open, fullHost, padding]);

  const held = useRef<Animation[]>([]);
  const sweep = (reverse: boolean, done?: () => void) => {
    const home = holder.current?.getBoundingClientRect();
    const dialog = fullHost?.closest('dialog');
    if (!home || !fullHost || !dialog || reducedMotion || typeof dialog.animate !== 'function') {
      done?.();
      return;
    }
    const [cx, cy] = [home.left + home.width / 2, home.top + home.height / 2];
    const at = `at ${cx}px ${cy}px`;
    const from = `circle(${Math.min(home.width, home.height) / 2}px ${at})`;
    const to = `circle(${Math.hypot(window.innerWidth, window.innerHeight)}px ${at})`;
    const full = fullHost.getBoundingClientRect();
    const small = `translate(${cx - full.left - full.width / 2}px, ${cy - full.top - full.height / 2}px) scale(${home.height / full.height})`;
    const timing: KeyframeAnimationOptions = {
      duration: reverse ? 380 : 560,
      easing: reverse ? 'cubic-bezier(0.32, 0.72, 0, 1)' : 'cubic-bezier(0.45, 0, 0.2, 1)',
      fill: reverse ? 'forwards' : 'none',
    };
    held.current.forEach((run) => run.cancel());
    const runs = [
      dialog.animate({ clipPath: reverse ? [to, from] : [from, to] }, timing),
      fullHost.animate({ transform: reverse ? ['none', small] : [small, 'none'] }, timing),
    ];
    held.current = reverse ? runs : [];
    if (done) runs[0].onfinish = done;
  };
  const closing = useRef(false);
  const collapse = () => {
    if (closing.current) return;
    closing.current = true;
    flushSync(() => setPanel(null));
    sweep(true, () => {
      closing.current = false;
      setExpanded(false);
      setPreviewStance(null);
      setPreviewSiege(null);
      setPreviewEffects({});
    });
  };
  useLayoutEffect(() => {
    if (open && fullHost) sweep(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fullHost]);

  const pickSkin = (materialSetId: number | null) => {
    pickedNow.current = { typeId, skin: materialSetId };
    setPicked(pickedNow.current);
    if (materialSetId === null) removeLocal(skinKey(typeId));
    else writeLocal(skinKey(typeId), String(materialSetId));
    const request = shownShip.current?.setSkin(materialSetId);
    if (!request) return;
    const token = ++wearRequest.current;
    setWearing(true);
    void request.then(() => {
      if (token === wearRequest.current) setWearing(false);
    });
  };

  const savePng = () => {
    setPngFailed(false);
    shownShip.current
      ?.capture()
      .then((blob) => downloadBlob(`${safeFileName(name, 'ship')}.png`, blob))
      .catch(() => setPngFailed(true));
  };

  const appearancePanel = (placement: 'page' | 'view') => (
    <ShipAppearancePanel
      open={appearanceOpen}
      onClose={() => setPanel(null)}
      section={panel ?? 'all'}
      typeId={typeId}
      name={name}
      skins={skins}
      current={skin}
      onPick={pickSkin}
      wearing={wearing}
      light={
        lookScale && {
          look,
          scale: lookScale,
          hasDirt,
          onChange: changeLook,
          onReset: resetLook,
        }
      }
      background={{ current: background, onPick: pickBackground }}
      logos={logos.available ? { on: logos.on, onChange: logos.toggle } : null}
      placement={placement}
      onDrawerHeight={setDrawerHeight}
    />
  );
  const toggleWarp = () => setWarp(!warp);
  const toggleSection = (section: AppearanceSection) =>
    setPanel((now) => (now === section ? null : section));
  const viewControls = (
    <ShipViewControls
      bar={phone || short}
      short={short}
      warp={canWarp ? { on: warp, onToggle: toggleWarp } : null}
      siege={
        canSiege && siegeFitted
          ? {
              kind: siegeKind(hullGroup),
              on: pose === 'siege',
              onToggle: () => {
                setWarp(false);
                setPreviewSiege(pose !== 'siege');
              },
            }
          : null
      }
      stances={
        stances.length > 0
          ? {
              list: stances,
              current: stances.find((kind) => kind === shownStance),
              onPick: setPreviewStance,
            }
          : null
      }
      effects={{
        list: effects.map((effect) => ({
          kind: effect.kind,
          typeId: effect.modules[0]!,
          on: effectIsOn(effect, running, previewEffects),
        })),
        onToggle: (kind, on) => setPreviewEffects({ ...previewEffects, [kind]: on }),
        onAllOff: () =>
          setPreviewEffects(Object.fromEntries(effects.map(({ kind }) => [kind, false]))),
      }}
      skin={
        skins.length > 0 || logos.available
          ? { open: panel === 'skin', onToggle: () => toggleSection('skin') }
          : null
      }
      scene={{ open: panel === 'scene', onToggle: () => toggleSection('scene') }}
    />
  );
  const controlsClass = cx(CONTROLS_CLASS, appearanceOpen && 'opacity-100');
  const shown = status === 'shown';
  const clearOfPanel =
    panel === null
      ? undefined
      : phone
        ? { paddingBottom: drawerHeight }
        : { paddingRight: SIDE_PANEL_WIDTH };
  return (
    <div className="group absolute inset-0">
      {!unavailable && (
        <div
          ref={holder}
          aria-hidden="true"
          className={cx('absolute inset-0', shown ? 'opacity-100' : 'opacity-0')}
        />
      )}
      <div
        className={cx(
          'pointer-events-none absolute overflow-hidden rounded-full',
          shown
            ? 'opacity-0 transition-opacity duration-150 motion-reduce:transition-none'
            : 'opacity-100'
        )}
        style={{ inset: `${padding * 50}%` }}
      >
        <ShipRender typeId={typeId} size={phone ? 256 : 512} eager />
      </div>
      {shown && (
        <div
          className={cx(
            'absolute left-1/2 -translate-x-1/2 [&_button]:max-h-[10cqw] [&_button]:max-w-[10cqw] [&_svg]:size-[min(1.25rem,3.5cqw)]',
            controlsClass
          )}
          style={{ bottom: controlsBottom }}
        >
          <IconButton
            icon={<ShipSkin />}
            label={t('fittings.ring.appearance')}
            size="sm"
            aria-haspopup="dialog"
            aria-expanded={panel === 'all'}
            className="bg-bg/70"
            onClick={() => setPanel('all')}
          />
          {canWarp && (
            <IconButton
              icon={<Warp />}
              label={t('fittings.ring.warpShip')}
              pressed={warp}
              size="sm"
              className="bg-bg/70"
              onClick={toggleWarp}
            />
          )}
          <IconButton
            icon={<Fullscreen />}
            label={t('fittings.ring.expandShip')}
            size="sm"
            aria-haspopup="dialog"
            className="bg-bg/70"
            onClick={() => {
              setPanel(null);
              setExpanded(true);
            }}
          />
        </div>
      )}
      {!open && appearancePanel('page')}
      <Modal
        open={open}
        onClose={collapse}
        title={name}
        placement="full"
        titleActions={
          <IconButton
            variant="plain"
            icon={<Download />}
            label={t('fittings.ring.savePng')}
            onClick={savePng}
          />
        }
      >
        <div className="absolute inset-0">
          <div className="absolute inset-0 flex flex-col" style={clearOfPanel}>
            <div className="relative min-h-0 flex-1">
              <div ref={setFullHost} aria-hidden="true" className="absolute inset-0 bg-bg" />
              {pngFailed && (
                <OutcomeNote
                  outcome={{ tone: 'alert', text: t('fittings.ring.savePngFailed') }}
                  as="p"
                  className="absolute left-3 top-3 rounded-xs bg-bg/70 px-2 py-1"
                />
              )}
            </div>
            {shown && viewControls}
          </div>
          {appearancePanel('view')}
        </div>
      </Modal>
    </div>
  );
}
