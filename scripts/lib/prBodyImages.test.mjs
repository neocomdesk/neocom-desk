import { describe, expect, it } from 'vitest';
import { bodyImages, brokenImages } from './prBodyImages.mjs';

const A = 'https://raw.githubusercontent.com/o/r/abc/before-390.png';
const B = 'https://raw.githubusercontent.com/o/r/abc/after-390.png';
const SENT = `| <img src="${A}" width="240"> | ![After](${B}) |`;

describe('bodyImages', () => {
  it('finds HTML and markdown images, in order', () => {
    expect(bodyImages(SENT)).toEqual([A, B]);
  });

  it('ignores an image shown as code', () => {
    expect(bodyImages(`\`<img src="${A}">\``)).toEqual([]);
  });

  it('is not blinded by a stray backtick in another paragraph', () => {
    expect(bodyImages(`a ` + '`' + ` b\n\n<img src='${A}'>\n\nc ` + '`')).toEqual([A]);
  });
});

describe('brokenImages', () => {
  it('reports nothing when the stored body still holds every image', () => {
    expect(brokenImages(SENT, `${SENT}\n\nfooter`)).toEqual([]);
  });

  it('names the images a rewritten body would show as text', () => {
    const stored = `| &lt;img src="\`\` ${A}" \`\` width="240"> | ![After](${B}) |`;
    expect(brokenImages(SENT, stored)).toEqual([A]);
  });
});
