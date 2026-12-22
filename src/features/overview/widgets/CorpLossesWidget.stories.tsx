import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import type { DetectedLossRow } from '@/features/corp/srpClaimTypes';
import { HOUR_MS } from '@/lib/age';
import { Widget } from './Widget';
import { corpLosses } from './data/corpLossesModels';
import type { CorpLossesFeed } from './data/corpFeeds';
import type { BuildContext, Feeds } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/CorpLossesWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 11, 21, 20, 0);
const PILOTS = ['Tamsin Varro', 'Ilse Quor', 'Dax Orlen', 'Mira Venn', 'Joss Kade', 'Nia Brandt'];
const HULLS = ['Drake', 'Thorax', 'Megathron', 'Rifter', 'Hurricane', 'Caracal'];
const SYSTEMS = ['Tama', 'Amamake', 'Jita', 'Old Man Star', 'Hek', 'Rens'];

const loss = (
  id: number,
  hoursAgo: number,
  value: number | null,
  over: Partial<DetectedLossRow> = {}
): DetectedLossRow => ({
  killmailId: id,
  hash: `h${id}`,
  victimCharacterId: 9000 + (id % PILOTS.length),
  hullTypeId: 100 + (id % HULLS.length),
  solarSystemId: 200 + (id % SYSTEMS.length),
  killedAt: NOW - hoursAgo * HOUR_MS,
  value,
  ...over,
});

const LOSSES: DetectedLossRow[] = [
  loss(1, 2, 212_000_000),
  loss(2, 9, 38_400_000),
  loss(3, 30, 6_400),
  loss(4, 52, 96_200_000),
  loss(5, 77, 61_000_000),
  loss(6, 120, null, { victimCharacterId: null }),
  loss(7, 150, 24_150_000),
  loss(8, 400, 188_500_000),
];

function feed(over: Partial<CorpLossesFeed> = {}): CorpLossesFeed {
  return {
    readable: true,
    needsReauth: false,
    fetchedAt: null,
    fromCache: false,
    losses: LOSSES,
    pilotNames: new Map(PILOTS.map((n, i) => [9000 + i, n])),
    typeNames: new Map(HULLS.map((n, i) => [100 + i, n])),
    systemNames: new Map(SYSTEMS.map((n, i) => [200 + i, n])),
    ...over,
  };
}

function Board({
  sizes,
  view,
  data = feed(),
}: {
  sizes: WidgetSize[];
  view: WidgetView;
  data?: CorpLossesFeed;
}): ReactNode {
  const { t } = useTranslation();
  const built = corpLosses(
    { corpLosses: { data, error: false, loading: false } } as Feeds,
    {
      t,
      now: NOW,
      zone: 'UTC',
      range: 30,
      activeCharacterId: 91,
      scopeAll: false,
      notTrainingAlert: false,
    } as BuildContext
  );
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Corp Board" meta="Ashen Vanguard" />
      <div className="flex flex-wrap items-start" style={{ gap: GRID_GAP }}>
        {sizes.map((size) => (
          <div key={size} style={flexRule(size, false)}>
            <Widget
              widget={{ id: size, kind: 'corpLosses', size, view, scope: 'header' }}
              previewView={built}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

const PHONE = { viewport: { value: 'mobile1', isRotated: false } } as const;

export const NumberEverySize: Story = {
  render: () => <Board sizes={['S', 'M', 'L', 'F']} view="number" />,
};
export const NumberPhone: Story = {
  render: () => <Board sizes={['S', 'M', 'L']} view="number" />,
  globals: PHONE,
};
export const TableEverySize: Story = {
  render: () => <Board sizes={['S', 'M', 'L', 'F']} view="table" />,
};
export const TablePhone: Story = {
  render: () => <Board sizes={['S', 'M', 'L']} view="table" />,
  globals: PHONE,
};
export const Empty: Story = {
  render: () => <Board sizes={['M']} view="table" data={feed({ losses: [] })} />,
};
export const EmptyPhone: Story = { ...Empty, globals: PHONE };
