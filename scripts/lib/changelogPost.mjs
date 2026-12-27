export const DISCORD_LIMIT = 2000;

export function postText({ title, body }) {
  return `**Neocom Desk Changelog: ${title}**\n\n${body}`;
}

export function discordMessages(text, limit = DISCORD_LIMIT) {
  const pieces = text
    .split(/(?<!\*\*)\n\n/)
    .flatMap((section) =>
      section.length <= limit
        ? [{ text: section, joiner: '\n\n' }]
        : section.split('\n').map((line, i) => ({ text: line, joiner: i === 0 ? '\n\n' : '\n' }))
    );
  const messages = [];
  for (const piece of pieces) {
    if (piece.text.length > limit) throw new Error(`Line too long for Discord: ${piece.text}`);
    const last = messages.at(-1);
    const joined = last === undefined ? null : `${last}${piece.joiner}${piece.text}`;
    if (joined !== null && joined.length <= limit) messages[messages.length - 1] = joined;
    else messages.push(piece.text);
  }
  return messages;
}
