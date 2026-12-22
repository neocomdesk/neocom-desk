import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  RowCaret,
  CharacterAvatar,
  ProgressBar,
  SEVERITY_TEXT,
  SeverityIcon,
  TypeIcon,
  entityLinkClassName,
} from '@/components/ui';
import { focusRingInsetClassName } from '@/components/ui/controlStyles';
import type { DeadlineSeverity } from '@/engine/character/severity';
import { openItemInfo } from '@/stores/itemInfoModal';
import { cx } from '@/lib/cx';
import type {
  SmartItem,
  SmartLead,
  SmartModel,
  SmartPicture,
  SmartSection,
  SmartStock,
} from './data/types';
import type { WidgetSize } from './kinds';
import { SMART_LIMIT, SMART_TILE_LIMIT, limitSections } from './smartLimit';

const LEAD_PICTURES = 5;
const RING = { lead: 48, tile: 38, wide: 52 } as const;

const isUrgent = (tone: DeadlineSeverity) => tone === 'critical' || tone === 'warning';

function Value({ tone, children }: { tone: DeadlineSeverity; children: string }) {
  const urgent = isUrgent(tone);
  return (
    <span
      className={cx(
        'inline-flex min-w-0 items-center gap-1 tabular-nums',
        urgent && SEVERITY_TEXT[tone]
      )}
    >
      {urgent && <SeverityIcon severity={tone} className="shrink-0" />}
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}

function PlanetRing({
  picture,
  tone,
  px,
}: {
  picture: Extract<SmartPicture, { kind: 'planet' }>;
  tone: DeadlineSeverity;
  px: number;
}) {
  const { typeId, left = 0, idle = false } = picture;
  const inner = px - 14;
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: px, height: px }}
    >
      {typeId === undefined ? (
        <span className="rounded-full bg-panel-2" style={{ width: inner, height: inner }} />
      ) : (
        <TypeIcon
          typeId={typeId}
          size={64}
          width={inner}
          height={inner}
          className={cx('rounded-full', idle && 'opacity-50')}
        />
      )}
      <svg viewBox="0 0 42 42" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="21" cy="21" r="19" fill="none" strokeWidth="3" className="stroke-panel-2" />
        {left > 0 && (
          <circle
            cx="21"
            cy="21"
            r="19"
            fill="none"
            strokeWidth="3"
            pathLength="100"
            strokeDasharray={`${left * 100} 100`}
            className={
              tone === 'critical'
                ? 'stroke-danger'
                : tone === 'warning'
                  ? 'stroke-warning'
                  : 'stroke-kind-planet-extraction'
            }
          />
        )}
      </svg>
    </span>
  );
}

function Picture({
  picture,
  tone,
  wide,
  ring,
}: {
  picture: SmartPicture;
  tone: DeadlineSeverity;
  wide: boolean;
  ring: number;
}) {
  if (picture.kind === 'planet') return <PlanetRing picture={picture} tone={tone} px={ring} />;
  if (picture.kind === 'pilot')
    return <CharacterAvatar characterId={picture.characterId} size={wide ? 'md' : 'sm'} />;
  const px = wide ? 40 : 28;
  return <TypeIcon typeId={picture.typeId} size={64} width={px} height={px} className="shrink-0" />;
}

function Lead({ lead, notes }: { lead: SmartLead; notes: readonly string[] }) {
  const several = lead.pictures.length > 1;
  const pictures = lead.pictures
    .slice(0, LEAD_PICTURES)
    .map((picture, i) => (
      <Picture key={i} picture={picture} tone={lead.tone} wide={!several} ring={RING.lead} />
    ));
  const state = (
    <span className="text-base leading-tight font-semibold md:text-xl">
      <Value tone={lead.tone}>{lead.state}</Value>
    </span>
  );
  return (
    <div className="grid gap-2 px-3 py-2.5">
      {lead.name === undefined ? (
        <>
          {state}
          {pictures.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {pictures}
              {lead.pictures.length > LEAD_PICTURES && (
                <span className="text-xs text-text-dim">
                  +{lead.pictures.length - LEAD_PICTURES}
                </span>
              )}
            </div>
          )}
          {lead.detail && <span className="text-xs text-text-dim">{lead.detail}</span>}
        </>
      ) : (
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1">
          <div className="md:row-span-2">{pictures}</div>
          <span className="line-clamp-3 text-sm font-semibold break-words md:self-end">
            {lead.name}
          </span>
          <div className="col-span-2 grid min-w-0 md:col-span-1 md:self-start">
            {state}
            {lead.detail && <span className="text-xs text-text-dim">{lead.detail}</span>}
          </div>
        </div>
      )}
      {(lead.next !== undefined || notes.length > 0) && (
        <div className="grid gap-1 border-t border-line pt-2 text-xs text-text-dim">
          {lead.next && <p>{lead.next}</p>}
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}
    </div>
  );
}

const STOCK_PARTS = [
  { key: 'listed', label: 'listed', className: 'bg-text-dim' },
  { key: 'ready', label: 'ready', className: 'bg-accent' },
  { key: 'jobs', label: 'inJobs', className: 'bg-kind-skill-training' },
  { key: 'source', label: 'toSource', className: 'border border-warning' },
] as const;

function StockBar({ stock }: { stock: SmartStock }) {
  const whole = Math.max(stock.target, stock.listed + stock.ready + stock.jobs + stock.source);
  return (
    <span className="flex h-2.5 w-full gap-px overflow-hidden rounded-xs" aria-hidden="true">
      {STOCK_PARTS.map(
        (part) =>
          stock[part.key] > 0 && (
            <span
              key={part.key}
              className={cx('min-w-1', part.className)}
              style={{ width: `${(stock[part.key] / whole) * 100}%` }}
            />
          )
      )}
    </span>
  );
}

function StockLegend() {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line px-3 py-2 text-xs text-text-dim">
      {STOCK_PARTS.map((part) => (
        <li key={part.key} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cx('size-2.5 rounded-[1px]', part.className)} />
          {t(`overview.widgets.stock.col.${part.label}`)}
        </li>
      ))}
    </ul>
  );
}

function DetailLine({ item, wide }: { item: SmartItem; wide: boolean }) {
  const text = wide ? (item.facts ?? [item.detail]).filter(Boolean).join(' · ') : item.detail;
  if (!text && !item.alert) return null;
  return (
    <span className="text-xs break-words text-text-dim">
      {text}
      {text && item.alert && ' · '}
      {item.alert && <span className="text-warning">{item.alert}</span>}
    </span>
  );
}

const linkedClassName = cx('group hover:bg-panel-2', focusRingInsetClassName);

function ItemShell({
  item,
  className,
  children,
}: {
  item: SmartItem;
  className: string;
  children: ReactNode;
}) {
  const { info } = item;
  if (info !== undefined)
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => openItemInfo(info.typeId, item.name)}
        className={cx(className, linkedClassName, 'w-full text-left')}
      >
        {children}
      </button>
    );
  if (item.to === undefined) return <div className={className}>{children}</div>;
  return (
    <Link to={item.to} className={cx(className, linkedClassName)}>
      {children}
    </Link>
  );
}

function ItemBar({ item, wide }: { item: SmartItem; wide: boolean }) {
  if (item.stock) return <StockBar stock={item.stock} />;
  if (!item.bar || !(wide || item.bar.always)) return null;
  return (
    <ProgressBar
      decorative
      label=""
      value={item.bar.share * 100}
      tone={item.bar.low ? 'warning' : 'accent'}
      size="xs"
    />
  );
}

function RowItem({ item, wide }: { item: SmartItem; wide: boolean }) {
  return (
    <ItemShell item={item} className="flex min-h-9 items-center gap-2.5 px-3 py-1.5">
      {item.picture && (
        <Picture picture={item.picture} tone={item.tone} wide={wide} ring={RING.tile} />
      )}
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span
          className={cx(
            'line-clamp-3 text-sm font-semibold break-words',
            item.info && entityLinkClassName()
          )}
        >
          {item.name}
        </span>
        <DetailLine item={item} wide={wide} />
        <ItemBar item={item} wide={wide} />
        {!wide && item.stock && item.facts && (
          <span className="sr-only">{item.facts.join(', ')}</span>
        )}
      </div>
      <div className="grid max-w-[45%] min-w-20 shrink-0 justify-items-end text-right text-sm">
        <Value tone={item.tone}>{item.value}</Value>
        {item.note && <span className="text-xs text-text-dim">{item.note}</span>}
      </div>
      {item.to !== undefined && <RowCaret />}
    </ItemShell>
  );
}

function TileItem({ item, wide }: { item: SmartItem; wide: boolean }) {
  return (
    <ItemShell
      item={item}
      className="flex h-full min-w-0 items-center gap-2 rounded-xs border border-line p-1.5"
    >
      {item.picture && (
        <Picture
          picture={item.picture}
          tone={item.tone}
          wide={wide}
          ring={wide ? RING.wide : RING.tile}
        />
      )}
      <div className="grid min-w-0 flex-1">
        <span className="flex items-center justify-between gap-1">
          <span className="line-clamp-2 text-sm font-semibold break-words">{item.name}</span>
          {item.to !== undefined && <RowCaret />}
        </span>
        <span className="text-sm">
          <Value tone={item.tone}>{item.value}</Value>
        </span>
        <DetailLine item={item} wide={wide} />
      </div>
    </ItemShell>
  );
}

function CardItem({ item }: { item: SmartItem }) {
  return (
    <ItemShell
      item={item}
      className="grid h-full min-w-0 content-start gap-2 rounded-xs border border-line p-2.5"
    >
      <div className="flex items-center gap-2.5">
        {item.picture?.kind === 'pilot' ? (
          <CharacterAvatar characterId={item.picture.characterId} size="lg" />
        ) : (
          item.picture && <Picture picture={item.picture} tone={item.tone} wide ring={RING.wide} />
        )}
        <div className="grid min-w-0">
          <span className="line-clamp-2 text-sm font-semibold break-words">{item.name}</span>
          <span className="text-base font-semibold">
            <Value tone={item.tone}>{item.value}</Value>
          </span>
          {item.note && <span className="text-xs text-text-dim">{item.note}</span>}
        </div>
      </div>
      <div className="grid gap-1">
        <DetailLine item={item} wide />
        <ItemBar item={item} wide />
        {item.after && <span className="text-xs text-text-dim">{item.after}</span>}
      </div>
    </ItemShell>
  );
}

const TILE_GRID: Record<WidgetSize, string> = {
  S: '',
  M: 'grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]',
  L: 'grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]',
  F: 'grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]',
};
const CARD_GRID = 'grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]';
const FLOW = ['', '', '@[40rem]:columns-2', '@[40rem]:columns-2 @[60rem]:columns-3'] as const;
const SIDE_BY_SIDE = [
  '',
  '',
  '@[40rem]:grid @[40rem]:grid-cols-2 @[40rem]:divide-x @[40rem]:divide-line',
  '@[60rem]:grid @[60rem]:grid-cols-3 @[60rem]:divide-x @[60rem]:divide-line',
] as const;

function SectionHeading({ section }: { section: SmartSection }) {
  if (section.title === undefined) return null;
  return (
    <h3 className="flex min-w-0 items-center gap-2 px-3 pt-2.5 pb-1 text-xs font-semibold text-text-dim">
      {section.characterId !== undefined && (
        <CharacterAvatar characterId={section.characterId} size="sm" />
      )}
      <span className="min-w-0 truncate">{section.title}</span>
    </h3>
  );
}

function Sections({
  sections,
  size,
  layout,
}: {
  sections: readonly SmartSection[];
  size: WidgetSize;
  layout: SmartModel['layout'];
}) {
  const wide = size !== 'M';
  const rows = layout === 'rows' || (layout === 'cards' && size !== 'F');
  const most = size === 'F' ? 3 : 1;
  const lone = sections.length === 1;
  const parts = Math.min(most, lone && size === 'F' ? sections[0]!.items.length : sections.length);
  const sideBySide = !lone && sections.length <= most;
  const columns =
    !rows || parts < 2
      ? undefined
      : sideBySide
        ? SIDE_BY_SIDE[parts]
        : cx('gap-0 [column-rule:1px_solid_var(--color-line)]', FLOW[parts]);
  return (
    <div className={columns}>
      {sections.map((section) => (
        <div key={section.key} className={cx('min-w-0', !lone && 'break-inside-avoid')}>
          <SectionHeading section={section} />
          {rows ? (
            <ul className="divide-y divide-line">
              {section.items.map((item) => (
                <li key={item.key} className="break-inside-avoid">
                  <RowItem item={item} wide={wide} />
                </li>
              ))}
            </ul>
          ) : (
            <ul
              className={cx(
                'grid gap-2 p-3',
                section.title !== undefined && 'pt-1',
                layout === 'cards' ? CARD_GRID : TILE_GRID[size]
              )}
            >
              {section.items.map((item) => (
                <li key={item.key} className="min-w-0">
                  {layout === 'cards' ? (
                    <CardItem item={item} />
                  ) : (
                    <TileItem item={item} wide={wide} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

function Figures({ figures }: { figures: NonNullable<SmartModel['figures']> }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line px-3 py-2 text-xs text-text-dim">
      {figures.title && <li>{figures.title}</li>}
      {figures.items.map((figure) => (
        <li key={figure.label} className="flex items-center gap-1">
          {figure.label}
          <b className="text-text">
            <Value tone={figure.tone ?? 'clear'}>{figure.value}</Value>
          </b>
        </li>
      ))}
    </ul>
  );
}

const unlinked = (sections: readonly SmartSection[]): SmartSection[] =>
  sections.map((section) => ({
    ...section,
    items: section.items.map((item) => ({ ...item, to: undefined, info: undefined })),
  }));

export function SmartBody({
  model,
  size,
  inert = false,
}: {
  model: SmartModel;
  size: WidgetSize;
  inert?: boolean;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const notes = model.notes ?? [];
  const chosen = size === 'F' && model.groups ? model.groups : model.sections;
  const total = chosen.reduce((sum, section) => sum + section.items.length, 0);
  if (size === 'S' || total === 0)
    return (
      <>
        <Lead lead={model.lead} notes={notes} />
        {size !== 'S' && model.figures && <Figures figures={model.figures} />}
      </>
    );

  const limit = (model.layout === 'tiles' ? SMART_TILE_LIMIT : SMART_LIMIT)[size];
  const limited = expanded ? chosen : limitSections(chosen, limit);
  const sections = inert ? unlinked(limited) : limited;
  const stocked = chosen.some((section) => section.items.some((item) => item.stock));
  const legend = size === 'M' ? undefined : model.legend;
  return (
    <div className="@container">
      <Sections sections={sections} size={size} layout={model.layout} />
      {total > limit && !inert && (
        <div className="border-t border-line px-3 py-1">
          <Button size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded
              ? t('overview.widgets.fewerRows')
              : t('overview.widgets.moreRows', { count: total - limit })}
          </Button>
        </div>
      )}
      {stocked && <StockLegend />}
      {model.figures && <Figures figures={model.figures} />}
      {(legend !== undefined || notes.length > 0) && (
        <div className="grid gap-1 border-t border-line px-3 py-2 text-xs text-text-dim">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
          {legend && <p>{legend}</p>}
        </div>
      )}
    </div>
  );
}
