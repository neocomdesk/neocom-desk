export const COMMS_MAX_CHARS = 400;

export function capLists(
  totals: readonly number[],
  render: (shown: number[]) => string,
  max: number
): string {
  const shown = [...totals];
  let line = render(shown);
  while (line.length > max) {
    const longest = shown.indexOf(Math.max(...shown));
    if (shown[longest] <= 1) break;
    shown[longest] -= 1;
    line = render(shown);
  }
  return line;
}
