import { useRef } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { TabScrollFrame } from './TabScrollFrame';
import {
  tabItemActiveClassName,
  tabItemClassName,
  tabItemIdleClassName,
  tabListClassName,
} from './tabStyles';

const views = ['Overview', 'Clones', 'Employment history', 'Ship replacement'];

const meta = {
  title: 'ui/TabScrollFrame',
  component: TabScrollFrame,
  tags: ['autodocs'],
  args: { scrollerRef: { current: null }, children: null },
  render: function Render() {
    const scrollerRef = useRef<HTMLDivElement>(null);
    return (
      <div className="max-w-72">
        <TabScrollFrame scrollerRef={scrollerRef}>
          <div className={tabListClassName}>
            {views.map((view, index) => (
              <a
                key={view}
                href="#tabs"
                className={`${tabItemClassName} ${index === 0 ? tabItemActiveClassName : tabItemIdleClassName}`}
              >
                {view}
              </a>
            ))}
          </div>
        </TabScrollFrame>
      </div>
    );
  },
} satisfies Meta<typeof TabScrollFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary A row wider than its frame: the chevron marks the end with more tabs. */
export const Overflowing: Story = {};
