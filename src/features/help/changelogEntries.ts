export interface ChangelogEntry {
  title: string;
  through: string | null;
  body: string;
}

const HEADING = /^## /m;
const THROUGH = /<!-- through: ([0-9a-f]+) -->\n?/;

export function parseChangelog(markdown: string): ChangelogEntry[] {
  return markdown
    .split(HEADING)
    .slice(1)
    .map((section) => {
      const [title = '', ...rest] = section.split('\n');
      const text = rest.join('\n');
      return {
        title: title.trim(),
        through: THROUGH.exec(text)?.[1] ?? null,
        body: text.replace(THROUGH, '').trim(),
      };
    });
}
