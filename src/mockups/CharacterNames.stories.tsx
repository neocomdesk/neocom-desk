import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataTable } from '@/components/ui';
import { CharacterCard } from '@/features/character/CharacterCard';

const characters = [1, 2, 3].map((n) => ({
  characterId: 90_100_000 + n,
  name: `Bartholomew Featherstonehaugh 0${n}`,
  ownerHash: `mock-${n}`,
  addedAt: 0,
}));

const noop = () => {};

const meta = {
  title: 'mockups/CharacterNames',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
  render: () => (
    <div className="mx-auto max-w-page space-y-4 p-4">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {characters.map((character) => (
          <CharacterCard
            key={character.characterId}
            character={character}
            stats={undefined}
            queue={undefined}
            notTrainingAlertEnabled={false}
            groups={[{ id: 'g', name: 'Miners', characterIds: [] }]}
            groupId={null}
            starred={false}
            isActive={false}
            alertCount={0}
            onSelect={noop}
            onToggleStar={noop}
            onMoveToGroup={noop}
            onRemove={noop}
            achievement={null}
          />
        ))}
      </ul>
      <DataTable
        label="Characters"
        rows={characters}
        rowKey={(row) => row.characterId}
        stackColumns={2}
        columns={[
          {
            id: 'name',
            header: 'Name',
            primary: true,
            render: (row) => (
              <span className="font-medium whitespace-normal wrap-break-word">{row.name}</span>
            ),
          },
          { id: 'sp', header: 'SP', align: 'right', render: () => '5.2M' },
          { id: 'wallet', header: 'Wallet', align: 'right', render: () => '1.2B ISK' },
        ]}
      />
    </div>
  ),
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Proposed: Story = {};

export const ProposedPhone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
