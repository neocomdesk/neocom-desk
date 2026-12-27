import { describe, expect, it } from 'vitest';
import { discordMessages, postText } from './changelogPost.mjs';

describe('postText', () => {
  it('puts the bold title over the entry body', () => {
    expect(postText({ title: 'Dec 1, 2026', body: '- One.' })).toBe(
      '**Neocom Desk Changelog: Dec 1, 2026**\n\n- One.'
    );
  });
});

describe('discordMessages', () => {
  it('keeps a short post whole', () => {
    expect(discordMessages('a\n\nb', 10)).toEqual(['a\n\nb']);
  });

  it('splits between sections, never inside one that fits', () => {
    expect(discordMessages('aaaa\n\nbbbb\n\ncccc', 10)).toEqual(['aaaa\n\nbbbb', 'cccc']);
  });

  it('splits an oversized section between lines', () => {
    expect(discordMessages('aaaa\nbbbb\ncccc', 10)).toEqual(['aaaa\nbbbb', 'cccc']);
  });

  it('refuses a line no message can hold', () => {
    expect(() => discordMessages('a'.repeat(11), 10)).toThrow(/too long/);
  });
});

describe('discordMessages headings', () => {
  it('keeps a bold heading with the list under it', () => {
    expect(discordMessages('**A**\n\n- aa\n\n**B**\n\n- bb', 14)).toEqual([
      '**A**\n\n- aa',
      '**B**\n\n- bb',
    ]);
  });
});
