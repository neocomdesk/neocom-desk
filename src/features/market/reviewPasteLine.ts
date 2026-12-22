const LINE_BREAK = /\r\n|\r|\n/g;

export function sameList(a: string, b: string): boolean {
  return a.replace(LINE_BREAK, '\n') === b.replace(LINE_BREAK, '\n');
}

export function reviewPasteLine(id: string, line: number | null): void {
  const field = document.getElementById(id);
  if (!(field instanceof HTMLTextAreaElement)) return;
  field.scrollIntoView?.({ block: 'center' });
  field.focus({ preventScroll: true });
  if (line === null) return;
  const lines = field.value.split('\n');
  if (line > lines.length) return;
  const start = lines.slice(0, line - 1).reduce((total, text) => total + text.length + 1, 0);
  const lineHeight = Number.parseFloat(getComputedStyle(field).lineHeight) || 0;
  const above = wrappedHeight(field, start);
  field.setSelectionRange(start, start + lines[line - 1]!.length);
  field.scrollTop = Math.max(0, above - 3 * lineHeight);
}

function wrappedHeight(field: HTMLTextAreaElement, end: number): number {
  const { value } = field;
  const { height, minHeight } = field.style;
  field.style.height = '0';
  field.style.minHeight = '0';
  field.value = value.slice(0, end);
  const measured = field.scrollHeight;
  field.value = value;
  field.style.height = height;
  field.style.minHeight = minHeight;
  return measured;
}
