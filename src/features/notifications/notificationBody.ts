function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function dedupeCharacterName(body: string, name: string | null): string {
  if (!name) return body;

  if (body.startsWith(name)) {
    const rest = body.slice(name.length).replace(/^(:|'s)?\s*/, '');
    if (rest.length > 0) return rest.charAt(0).toUpperCase() + rest.slice(1);
  }

  const trailing = new RegExp(`\\s+from ${escapeRegExp(name)}\\.$`);
  if (trailing.test(body)) return body.replace(trailing, '.');

  return body;
}

export function bodyLines(body: string): { head: string; rest: string } {
  const [head = '', ...rest] = body.split('\n');
  return { head, rest: rest.join(' · ') };
}

export const bodyOnOneLine = (body: string): string => body.replaceAll('\n', ' · ');
