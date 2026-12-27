import { describe, expect, it } from 'vitest';
import changelog from './changelog.md?raw';
import { parseChangelog } from './changelogEntries';

describe('parseChangelog', () => {
  it('splits entries at level-two headings, newest first as written', () => {
    const entries = parseChangelog(
      '## Dec 2 – Dec 4, 2026\n\n<!-- through: abc123 -->\n\n**Market**\n\n- One.\n\n## Dec 1, 2026\n\n- Two.\n'
    );
    expect(entries).toEqual([
      { title: 'Dec 2 – Dec 4, 2026', through: 'abc123', body: '**Market**\n\n- One.' },
      { title: 'Dec 1, 2026', through: null, body: '- Two.' },
    ]);
  });

  it('reads the shipped file: every entry has a body and the newest says where it ends', () => {
    const entries = parseChangelog(changelog);
    expect(entries.every((entry) => entry.title && entry.body)).toBe(true);
    expect(new Set(entries.map((entry) => entry.title)).size).toBe(entries.length);
    expect(entries[0]?.through).toMatch(/^[0-9a-f]{40}$/);
  });
});
