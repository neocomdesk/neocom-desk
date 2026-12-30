import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { Disclosure, IconButton, SlideOver } from '@/components/ui';
import { DrawerResizeHandle } from '@/components/ui/DrawerResizeHandle';
import { usePortalContainer } from '@/components/ui/portalContainer';
import { Close } from '@/components/ui/icons';
import { useDrawerResize } from '@/components/ui/useDrawerResize';
import { cx } from '@/lib/cx';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import { useOverlayHistory } from '@/lib/useOverlayHistory';
import { backgroundPreviewUrl, SHIP_BACKGROUNDS, type ShipBackground } from './shipBackground';
import { useAppearanceFold } from './useAppearanceFold';
import { ShipLookControls, type ShipLookSettings } from './ShipLookControls';
import { PREVIEW_CLASS, PreviewTileGrid } from './PreviewTileGrid';
import { SkinPanel, type LogosSetting, type ShipPaint } from './SkinPanel';
import { loadParagonIndex } from '../paragonHub';

const CHECKERBOARD_CLASS =
  'bg-[repeating-conic-gradient(var(--color-line)_0_25%,var(--color-panel-2)_0_50%)] bg-size-[0.75rem_0.75rem]';

const DRAWER_CLASS = {
  page: 'fixed bottom-[var(--bottom-action-clearance)] z-30',
  view: 'absolute bottom-0 z-10 pb-[env(safe-area-inset-bottom)]',
} as const;

interface AppearanceBackground {
  current: ShipBackground;
  onPick: (background: ShipBackground) => void;
}

export type AppearanceSection = 'all' | 'skin' | 'scene';

const TITLE_KEY = {
  all: 'fittings.ring.appearance',
  skin: 'fittings.ring.shipSkin',
  scene: 'fittings.ring.view.scene',
} as const;

interface ShipAppearancePanelProps {
  open: boolean;
  onClose: () => void;
  section: AppearanceSection;
  typeId: number;
  name: string;
  skins: readonly SkinChoice[];
  paint: ShipPaint;
  background: AppearanceBackground;
  light: ShipLookSettings | null;
  logos: LogosSetting | null;
  placement: keyof typeof DRAWER_CLASS;
  onDrawerHeight: (height: number) => void;
}

export function ShipAppearancePanel({
  open,
  onClose,
  name,
  placement,
  onDrawerHeight,
  ...rest
}: ShipAppearancePanelProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const title = t(TITLE_KEY[rest.section]);
  const body = <AppearanceBody {...rest} />;
  if (phone)
    return (
      <SkinDrawer
        open={open}
        onClose={onClose}
        title={title}
        name={name}
        placement={placement}
        onHeight={onDrawerHeight}
      >
        {body}
      </SkinDrawer>
    );
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={title}
      subtitle={name}
      className={placement === 'view' ? 'md:top-[calc(2.75rem+1px)]' : undefined}
    >
      {body}
    </SlideOver>
  );
}

function AppearanceBody({
  section,
  typeId,
  skins,
  paint,
  background,
  light,
  logos,
}: Omit<ShipAppearancePanelProps, 'open' | 'onClose' | 'name' | 'placement' | 'onDrawerHeight'>) {
  const { t } = useTranslation();
  const backgroundFold = useAppearanceFold('background');
  const lightFold = useAppearanceFold('light');
  const skinFold = useAppearanceFold('skin');
  const backgroundList = <BackgroundGrid current={background.current} onPick={background.onPick} />;
  const onSale = useOnSale(section === 'scene' ? null : typeId);
  const skinBody = (skins.length > 0 || logos || onSale > 0) && (
    <SkinPanel
      key={typeId}
      typeId={typeId}
      skins={skins}
      paint={paint}
      logos={logos}
      onSale={onSale}
    />
  );
  const lightLabel = t(
    light?.hasDirt ? 'fittings.ring.light.sunAndDirt' : 'fittings.ring.light.sun'
  );
  if (section === 'scene')
    return (
      <div className="space-y-3">
        {backgroundList}
        {light && (
          <section aria-label={lightLabel} className="border-t border-line pt-3">
            <ShipLookControls {...light} />
          </section>
        )}
      </div>
    );
  if (section === 'skin') return skinBody || null;
  const worn = paint.design?.name || skins.find((skin) => skin.materialSetId === paint.skin)?.name;
  return (
    <div className="space-y-2">
      <Disclosure
        label={t('fittings.ring.background')}
        trailing={t(`fittings.ring.backgrounds.${background.current}`)}
        expanded={!backgroundFold.folded}
        onToggle={backgroundFold.toggle}
      >
        {backgroundList}
      </Disclosure>
      {light && (
        <Disclosure label={lightLabel} expanded={!lightFold.folded} onToggle={lightFold.toggle}>
          <ShipLookControls {...light} />
        </Disclosure>
      )}
      {skinBody && (
        <Disclosure
          label={t('fittings.ring.shipSkin')}
          trailing={<bdi>{worn ?? t('fittings.ring.defaultSkin')}</bdi>}
          expanded={!skinFold.folded}
          onToggle={skinFold.toggle}
        >
          {skinBody}
        </Disclosure>
      )}
    </div>
  );
}

function useOnSale(typeId: number | null): number {
  const load = useCallback(() => loadParagonIndex(), []);
  const index = useKeyedLoad(typeId === null ? null : 'index', load).data;
  return (typeId !== null && index?.ships.get(typeId)) || 0;
}

function BackgroundGrid({
  current,
  onPick,
}: {
  current: ShipBackground;
  onPick: (background: ShipBackground) => void;
}) {
  const { t } = useTranslation();
  const tiles = SHIP_BACKGROUNDS.map((id) => {
    const url = backgroundPreviewUrl(id);
    return {
      key: id,
      id,
      name: t(`fittings.ring.backgrounds.${id}`),
      preview: url ? (
        <img src={url} alt="" loading="lazy" className={cx(PREVIEW_CLASS, 'object-cover')} />
      ) : (
        <span aria-hidden="true" className={cx(PREVIEW_CLASS, CHECKERBOARD_CLASS)} />
      ),
    };
  });
  return (
    <PreviewTileGrid
      label={t('fittings.ring.background')}
      tiles={tiles}
      current={current}
      onPick={onPick}
    />
  );
}

function SkinDrawer({
  open,
  onClose,
  title,
  name,
  placement,
  onHeight,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  name: string;
  placement: keyof typeof DRAWER_CLASS;
  onHeight: (height: number) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const container = usePortalContainer();
  useOverlayHistory(open, onClose);
  const resize = useDrawerResize({
    min: 120,
    initial: 300,
    step: 24,
    maxFraction: 0.6,
    onDismiss: onClose,
    enabled: open,
  });
  useLayoutEffect(() => {
    onHeight(resize.height);
  }, [resize.height, onHeight]);
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  const drawer = (
    <section
      ref={ref}
      aria-label={title}
      tabIndex={-1}
      style={resize.style}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      className={cx(
        'motion-rise-full inset-x-0 flex flex-col rounded-t-md border-t border-line bg-panel shadow-2xl outline-none',
        DRAWER_CLASS[placement]
      )}
    >
      <DrawerResizeHandle
        resize={resize}
        label={t('fittings.ring.resizeSkins')}
        className="rounded-t-md"
      />
      <div
        {...resize.dragProps}
        className="flex shrink-0 touch-none items-center justify-between gap-2 px-3 pb-2"
      >
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-xs text-text-dim">{name}</p>
        </div>
        <IconButton icon={<Close />} label={t('common.close')} onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">{children}</div>
    </section>
  );
  return placement === 'page' ? createPortal(drawer, container ?? document.body) : drawer;
}
