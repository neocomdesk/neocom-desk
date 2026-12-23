import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const UI_DIR = 'src/components/ui';

function exportedComponents(): Map<string, string> {
  const source = readFileSync(join(UI_DIR, 'index.ts'), 'utf8');
  const components = new Map<string, string>();
  for (const [, names, module] of source.matchAll(
    /^export\s*\{([^}]*)\}\s*from\s*'\.\/(\w+)';/gm
  )) {
    for (const raw of names.split(',')) {
      const name = raw.trim();
      if (/^[A-Z][a-z]\w*$/.test(name) && !name.endsWith('Context')) components.set(name, module);
    }
  }
  return components;
}

const components = exportedComponents();
const hasStory = (module: string) => existsSync(join(UI_DIR, `${module}.stories.tsx`));
const unstoried = [...components].filter(([, module]) => !hasStory(module)).map(([name]) => name);

describe('ui story coverage', () => {
  it('finds the primitives', () => {
    expect(components.size).toBeGreaterThan(50);
  });

  it('every component has a story', () => {
    expect(
      unstoried,
      `No story for ${unstoried.join(', ')}. Add src/components/ui/<Module>.stories.tsx ` +
        `(see Button.stories.tsx).`
    ).toEqual([]);
  });
});
