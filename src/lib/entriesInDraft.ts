const LINE_BREAK = /\r\n|\r|\n/;

export function entriesInDraft<T extends { lines: number[] }>(
  draft: string,
  appraised: string | undefined,
  entries: T[]
): T[] {
  if (appraised === undefined) return entries;
  const then = appraised.split(LINE_BREAK);
  const now = draft.split(LINE_BREAK);
  return entries.flatMap((entry) => {
    const bad = new Set(entry.lines.map((line) => then[line - 1]));
    const lines = now.flatMap((text, index) => (bad.has(text) ? [index + 1] : []));
    return lines.length > 0 ? [{ ...entry, lines }] : [];
  });
}
