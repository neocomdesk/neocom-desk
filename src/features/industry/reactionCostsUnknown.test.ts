import { describe, expect, it } from 'vitest';
import { reactionCostsUnknown } from './reactionCostsUnknown';

interface Node {
  typeID: number;
  subBuild?: { inputs: Node[] };
}
const built = (typeID: number, inputs: Node[] = []): Node => ({ typeID, subBuild: { inputs } });
const nested = [built(1, [built(2)])];
const methodFor = (typeID: number) => (typeID === 2 ? 'reaction' : 'manufacturing');
const input = {
  materials: nested,
  methodFor,
  hasReactionFacility: true,
  reactionIndexUnknown: true,
};

describe('reactionCostsUnknown', () => {
  it('blocks a built reaction whose cost index is missing or still loading', () => {
    expect(reactionCostsUnknown(input)).toBe(true);
  });

  it('leaves a plan alone when it builds no reaction', () => {
    expect(reactionCostsUnknown({ ...input, materials: [built(1)] })).toBe(false);
  });

  it('leaves a plan alone when the index is known or reactions use the main facility', () => {
    expect(reactionCostsUnknown({ ...input, reactionIndexUnknown: false })).toBe(false);
    expect(reactionCostsUnknown({ ...input, hasReactionFacility: false })).toBe(false);
  });
});
