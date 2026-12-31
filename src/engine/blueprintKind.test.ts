import { describe, expect, it } from 'vitest';
import {
  assetBlueprintKind,
  contractLineBlueprintKind,
  isCopyableBlueprintName,
  isUnpricedBlueprint,
  mayBeBlueprintName,
  statedBlueprintKind,
} from './blueprintKind';

const BLUEPRINTS: ReadonlySet<number> = new Set([691, 46166]);

describe('statedBlueprintKind', () => {
  it('reads a copy from raw_quantity -2 or from its runs', () => {
    expect(statedBlueprintKind({ raw_quantity: -2 })).toBe('copy');
    expect(statedBlueprintKind({ runs: 1 })).toBe('copy');
    expect(statedBlueprintKind({ raw_quantity: -1, runs: 1 })).toBe('copy');
  });

  it('reads an original from raw_quantity -1, and nothing from its absence', () => {
    expect(statedBlueprintKind({ raw_quantity: -1 })).toBe('original');
    expect(statedBlueprintKind({})).toBeNull();
  });
});

describe('contractLineBlueprintKind', () => {
  it('never takes a blueprint ESI says nothing about for an original', () => {
    expect(contractLineBlueprintKind({ type_id: 691 }, BLUEPRINTS)).toBe('unstated');
  });

  it('keeps what ESI states', () => {
    expect(contractLineBlueprintKind({ type_id: 691, raw_quantity: -1 }, BLUEPRINTS)).toBe(
      'original'
    );
    expect(contractLineBlueprintKind({ type_id: 691, raw_quantity: -2 }, BLUEPRINTS)).toBe('copy');
  });

  it('reads a copy even when its type is not in the blueprint set', () => {
    expect(contractLineBlueprintKind({ type_id: 7, raw_quantity: -2 }, BLUEPRINTS)).toBe('copy');
  });

  it('says nothing about an assembled item that is not a blueprint', () => {
    expect(contractLineBlueprintKind({ type_id: 34, raw_quantity: -1 }, BLUEPRINTS)).toBeNull();
    expect(contractLineBlueprintKind({ type_id: 34 }, BLUEPRINTS)).toBeNull();
  });
});

describe('isUnpricedBlueprint', () => {
  it('holds for a copy and an unstated blueprint only', () => {
    expect(isUnpricedBlueprint('copy')).toBe(true);
    expect(isUnpricedBlueprint('unstated')).toBe(true);
    expect(isUnpricedBlueprint('original')).toBe(false);
    expect(isUnpricedBlueprint(null)).toBe(false);
  });
});

describe('isCopyableBlueprintName', () => {
  it('leaves out reaction formulas, which have no copies', () => {
    expect(isCopyableBlueprintName('Porpoise Blueprint')).toBe(true);
    expect(isCopyableBlueprintName('Carbon Fiber Reaction Formula')).toBe(false);
  });
});

describe('assetBlueprintKind', () => {
  it('reads a flagged copy as a BPC', () => {
    expect(assetBlueprintKind({ type_id: 691, is_blueprint_copy: true }, BLUEPRINTS)).toBe('copy');
  });

  it('reads a flagged copy as a BPC before the blueprint set has loaded', () => {
    expect(assetBlueprintKind({ type_id: 691, is_blueprint_copy: true }, null)).toBe('copy');
  });

  it('reads an unflagged blueprint type as a BPO', () => {
    expect(assetBlueprintKind({ type_id: 691 }, BLUEPRINTS)).toBe('original');
    expect(assetBlueprintKind({ type_id: 46166, is_blueprint_copy: false }, BLUEPRINTS)).toBe(
      'original'
    );
  });

  it('says nothing about an unflagged asset while the blueprint set is unknown', () => {
    expect(assetBlueprintKind({ type_id: 691 }, null)).toBeNull();
  });

  it('says nothing about a type that is not a blueprint', () => {
    expect(assetBlueprintKind({ type_id: 34 }, BLUEPRINTS)).toBeNull();
  });
});

describe('mayBeBlueprintName', () => {
  it('matches blueprint and reaction formula names', () => {
    expect(mayBeBlueprintName('Rifter Blueprint')).toBe(true);
    expect(mayBeBlueprintName('Carbon Fiber Reaction Formula')).toBe(true);
    expect(mayBeBlueprintName('Tritanium Formula')).toBe(true);
  });

  it('does not match ordinary items', () => {
    expect(mayBeBlueprintName('Tritanium')).toBe(false);
    expect(mayBeBlueprintName('Rifter')).toBe(false);
    expect(mayBeBlueprintName('Blueprints for Dummies Book')).toBe(false);
  });
});
