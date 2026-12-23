interface BuiltNode {
  typeID: number;
  subBuild?: { inputs: readonly BuiltNode[] };
}

interface ReactionCostsInput {
  materials: readonly BuiltNode[];
  methodFor: (typeID: number) => string | undefined;
  hasReactionFacility: boolean;
  reactionIndexUnknown: boolean;
}

export function reactionCostsUnknown({
  materials,
  methodFor,
  hasReactionFacility,
  reactionIndexUnknown,
}: ReactionCostsInput): boolean {
  if (!hasReactionFacility || !reactionIndexUnknown) return false;
  const reacts = (list: readonly BuiltNode[]): boolean =>
    list.some(
      ({ typeID, subBuild }) =>
        subBuild !== undefined && (methodFor(typeID) === 'reaction' || reacts(subBuild.inputs))
    );
  return reacts(materials);
}
