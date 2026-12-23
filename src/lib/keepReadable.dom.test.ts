import { describe, expect, it } from 'vitest';
import { keepReadable } from './keepReadable';

function page() {
  const root = document.createElement('div');
  root.innerHTML = '<section aria-hidden="true"><i></i><b></b></section>';
  root.setAttribute('data-aria-hidden', 'true');
  root.setAttribute('aria-hidden', 'true');
  return { root, first: root.querySelector('i')!, second: root.querySelector('b')! };
}

describe('keepReadable', () => {
  it('lifts only what Radix hid, and puts it back', () => {
    const { root, first } = page();
    const restore = keepReadable(first);
    expect(root).not.toHaveAttribute('aria-hidden');
    expect(first.parentElement).toHaveAttribute('aria-hidden', 'true');
    restore();
    expect(root).toHaveAttribute('aria-hidden', 'true');
  });

  it('lifts the element itself when it was hidden', () => {
    const { root } = page();
    const restore = keepReadable(root);
    expect(root).not.toHaveAttribute('aria-hidden');
    restore();
    expect(root).toHaveAttribute('aria-hidden', 'true');
  });

  it('stays lifted until the last of two is done', () => {
    const { root, first, second } = page();
    const restoreFirst = keepReadable(first);
    const restoreSecond = keepReadable(second);
    restoreFirst();
    expect(root).not.toHaveAttribute('aria-hidden');
    restoreSecond();
    expect(root).toHaveAttribute('aria-hidden', 'true');
  });

  it('leaves the page readable when the panel that hid it is gone', () => {
    const { root, first } = page();
    const restore = keepReadable(first);
    root.removeAttribute('data-aria-hidden');
    restore();
    expect(root).not.toHaveAttribute('aria-hidden');
  });
});
