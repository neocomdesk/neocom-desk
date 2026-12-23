import { useId, useState, type ReactNode } from 'react';
import { PageSettingsButton } from '@/features/settings/PageSettingsModal';
import { PiSettingsForm } from '@/features/settings/PiSettingsForm';
import {
  Button,
  DataAgeBadge,
  IconButton,
  PageHeader,
  Popover,
  PopoverContent,
  PopoverTrigger,
  TabPanel,
  Tabs,
  useTabsId,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import * as Icon from '@/components/ui/icons';
import { Caret } from '@/components/ui/Disclosure';
import { NativeSelect } from '@/components/ui/NativeSelect';
import {
  focusRingInsetClassName,
  popoverValueClassName,
  rowInteractiveClassName,
} from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';

import { PlaceLink } from '@/features/entities';
import type { Fact, Place } from './piRedesignFixtures';
import { PricesUnavailable } from '@/features/pi/PricesUnavailable';
import { useOverlay, usePriced } from './piRedesignOverlayState';

export type PiTab = 'colonies' | 'plan' | 'map';

export function PiPage({
  initialTab,
  dueCount,
  panels,
  overlay,
  figures = () => true,
}: {
  initialTab: PiTab;
  dueCount: number;
  panels: (goTo: (tab: PiTab) => void) => Record<PiTab, ReactNode>;
  overlay: (goTo: (tab: PiTab) => void) => ReactNode;
  figures?: (tab: PiTab) => boolean;
}) {
  const [tab, setTab] = useState<PiTab>(initialTab);
  const tabsId = useTabsId();
  const show = useOverlay();
  const priced = usePriced();
  return (
    <div className="mx-auto max-w-page space-y-3">
      <PageHeader
        title="Planetary Industry"
        meta={<DataAgeBadge date={new Date()} />}
        actions={
          <>
            <IconButton
              icon={<Icon.Tip />}
              label="New to PI?"
              onClick={() => show({ kind: 'explainer' })}
            />
            <PageSettingsButton pageName="Planetary Industry" section="industry">
              <PiSettingsForm />
            </PageSettingsButton>
            <IconButton icon={<Icon.Refresh />} label="Refresh" />
          </>
        }
      />
      <Tabs
        tabsId={tabsId}
        label="Planetary Industry views"
        value={tab}
        onChange={(id) => setTab(id as PiTab)}
        tabs={[
          {
            id: 'colonies',
            label: 'Colonies',
            ...(dueCount > 0 ? { count: dueCount, countTone: 'danger' as const } : {}),
          },
          { id: 'plan', label: 'Plan' },
          { id: 'map', label: 'Map' },
        ]}
      />
      <TabPanel tabsId={tabsId} tabId={tab} className="space-y-3">
        {!priced && <PricesUnavailable />}
        {panels(setTab)[tab]}
        {priced && figures(tab) && <PriceLine />}
      </TabPanel>
      {overlay(setTab)}
    </div>
  );
}

function PriceLine() {
  const [hub, setHub] = useState('Jita');
  const titleId = useId();
  return (
    <p className="text-xs text-text-dim">
      ISK figures are estimates at{' '}
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className={popoverValueClassName}>
            {hub}
          </button>
        </PopoverTrigger>
        <PopoverContent
          aria-labelledby={titleId}
          align="start"
          className="w-60 space-y-2 p-3 text-xs"
        >
          <p id={titleId} className="font-semibold text-text">
            Where do you sell?
          </p>
          <NativeSelect
            aria-label="Where do you sell?"
            size="sm"
            value={hub}
            onChange={(event) => setHub(event.target.value)}
          >
            <option>Jita</option>
            <option>Rens</option>
            <option>Amarr</option>
            <option>Dodixie</option>
            <option>Hek</option>
          </NativeSelect>
          <p className="text-text-dim">Rens is nearest to your colonies, 4 jumps.</p>
        </PopoverContent>
      </Popover>{' '}
      prices, after 10% customs.
    </p>
  );
}

export function Headline({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-1">
      <div className="min-w-0">{children}</div>
      {aside}
    </div>
  );
}

export function Tier({ tier }: { tier: number }) {
  return <Pill>{`P${tier}`}</Pill>;
}

export function OpenRow({
  name,
  open,
  onToggle,
  children,
  detail,
  className,
}: {
  name: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  detail: ReactNode;
  className?: string;
}) {
  return (
    <div className="border-t border-line first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? `Hide details for ${name}` : `Show details for ${name}`}
        onClick={onToggle}
        className={cx(
          'flex w-full items-center gap-3 px-3 text-left',
          rowInteractiveClassName,
          focusRingInsetClassName,
          className
        )}
      >
        {children}
        <Caret expanded={open} />
      </button>
      {open && <div className="bg-panel-2/50 px-3 pt-1 pb-3 md:pl-16">{detail}</div>}
    </div>
  );
}

export function SystemName({ place, className }: { place: Place; className?: string }) {
  return (
    <PlaceLink id={place.id} className={className}>
      {place.name}
    </PlaceLink>
  );
}

export function Facts({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[8rem_1fr]">
      {facts.map((fact) => (
        <div key={fact.label} className="contents">
          <dt className="text-text-dim">{fact.label}</dt>
          <dd className="max-sm:mb-1">
            {fact.value}
            {fact.place && (
              <>
                {' '}
                <SystemName place={fact.place} />
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function LinkButton({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <Button size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}
