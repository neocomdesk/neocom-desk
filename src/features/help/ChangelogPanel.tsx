import { useState } from 'react';
import Markdown from 'react-markdown';
import { Disclosure, LoadFailedState, Spinner } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { parseChangelog, type ChangelogEntry } from './changelogEntries';

async function loadChangelog(): Promise<ChangelogEntry[]> {
  const { default: markdown } = await import('./changelog.md?raw');
  return parseChangelog(markdown);
}

function Entry({ entry, openAtFirst }: { entry: ChangelogEntry; openAtFirst: boolean }) {
  const [expanded, setExpanded] = useState(openAtFirst);
  return (
    <Disclosure
      heading
      label={<span lang="en">{entry.title}</span>}
      expanded={expanded}
      onToggle={() => setExpanded((open) => !open)}
    >
      <div lang="en" className="space-y-3 px-3 py-3 text-sm [overflow-wrap:anywhere]">
        <Markdown
          skipHtml
          components={{
            p: ({ children }) => <p className="mb-1">{children}</p>,
            ul: ({ children }) => (
              <ul className="list-disc space-y-1 pl-5 marker:text-text-faint">{children}</ul>
            ),
          }}
        >
          {entry.body}
        </Markdown>
      </div>
    </Disclosure>
  );
}

export function ChangelogPanel() {
  const entries = useAsyncLoad(loadChangelog);
  if (entries.status === 'loading') return <Spinner block="panel" />;
  if (!entries.data) return <LoadFailedState onRetry={entries.retry} />;
  return (
    <DividedList surface="panel">
      {entries.data.map((entry, index) => (
        <Entry key={entry.title} entry={entry} openAtFirst={index === 0} />
      ))}
    </DividedList>
  );
}
