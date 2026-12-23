import { useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import {
  buttonClassName,
  Disclosure,
  MenuGroup,
  RowActionsMenu,
  RowMoreActions,
  TypeIcon,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { OpenInEveItemMenuItems, ShowInfoMenuItem } from '@/features/market/ItemContextMenu';
import { ViewInMarketMenuItem } from '@/features/market/ViewInMarketMenuItem';
import { cx } from '@/lib/cx';
import { piProductHref } from '../piPlanLink';
import type { PlanNames } from './planPage';

export function Art({ typeId, size = 32 }: { typeId: number; size?: 20 | 24 | 32 | 48 }) {
  return <TypeIcon typeId={typeId} size={size > 24 ? 64 : 32} width={size} height={size} />;
}

export function ColonyName({
  names,
  planetId,
}: {
  names: Pick<PlanNames, 'colony'>;
  planetId: number;
}) {
  const { planet, character } = names.colony(planetId);
  return (
    <>
      {planet}
      {character && (
        <>
          {' '}
          <span className="block text-xs font-normal text-text-dim">{character}</span>
        </>
      )}
    </>
  );
}

export function ProductMenu({
  typeId,
  name,
  extra,
  children,
}: {
  typeId: number;
  name: string;
  extra?: ReactNode;
  children: ReactElement;
}) {
  return (
    <RowActionsMenu
      name={name}
      linksKeepBrowserMenu
      items={
        <>
          <MenuGroup id="primary">
            <ViewInMarketMenuItem typeId={typeId} />
            <ShowInfoMenuItem typeId={typeId} itemName={name} />
          </MenuGroup>
          <MenuGroup id="game">
            <OpenInEveItemMenuItems typeId={typeId} />
          </MenuGroup>
          {extra}
        </>
      }
    >
      {children}
    </RowActionsMenu>
  );
}

export function Section({
  title,
  summary,
  children,
}: {
  title: string;
  summary?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Disclosure
      label={title}
      trailing={summary}
      expanded={open}
      onToggle={() => setOpen(!open)}
      className="border-t border-line first:border-t-0"
    >
      <div className="p-3">{children}</div>
    </Disclosure>
  );
}

export function PickRow({
  name,
  art,
  note,
  figure,
  good = false,
  onClick,
}: {
  name: string;
  art: ReactNode;
  note: ReactNode;
  figure: string;
  good?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className={cx(
        'flex min-h-12 w-full items-center gap-3 border-t border-line px-3 py-1.5 text-left first:border-t-0',
        rowInteractiveClassName,
        focusRingInsetClassName
      )}
    >
      {art}
      <span className="grid min-w-0 flex-1 gap-x-4 lg:grid-cols-[16rem_1fr] lg:items-center">
        <span className="text-sm font-semibold text-accent">{name}</span>{' '}
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-dim">
          {note}
        </span>
      </span>{' '}
      <span className={cx('shrink-0 text-xs tabular-nums', good && 'text-success')}>{figure}</span>
      <Icon.GoTo className="size-4 shrink-0 text-text-dim" aria-hidden="true" />
    </button>
  );
}

export function Part({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-semibold">{heading}</h3>
      {children}
    </section>
  );
}

export function OnMapLink({ typeId }: { typeId: number }) {
  const { t } = useTranslation();
  const { search } = useLocation();
  return (
    <Link to={piProductHref(typeId, search)} className={buttonClassName({ size: 'sm' })}>
      {t('piPlan.page.chain.onMap')}
    </Link>
  );
}

export function DetailActions({ children }: { children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <RowMoreActions variant="ghost" size="sm" />
    </div>
  );
}
