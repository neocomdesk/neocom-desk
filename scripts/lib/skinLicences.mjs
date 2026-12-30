const PERMANENT = -1;

export function bakeSkinLicences({ skins, licences, skinMaterials, types }) {
  const published = new Set(types.filter((type) => type.published).map((type) => type._key));
  const materialSets = new Map(skinMaterials.map((row) => [row._key, row.materialSetID]));
  const bySkin = Map.groupBy(
    licences.filter((row) => published.has(row._key)),
    (row) => row.skinID
  );
  const found = {};
  for (const { _key, skinMaterialID, types: hulls = [], visibleTranquility } of skins) {
    const set = materialSets.get(skinMaterialID);
    const sold = bySkin.get(_key);
    if (!visibleTranquility || set === undefined || !sold) continue;
    for (const hull of hulls) ((found[hull] ??= {})[set] ??= []).push(...sold);
  }
  for (const sets of Object.values(found)) {
    for (const [set, rows] of Object.entries(sets)) {
      const permanent = rows.filter((row) => row.duration === PERMANENT);
      sets[set] = (permanent.length > 0 ? permanent : rows)
        .sort((a, b) => a._key - b._key)
        .map(({ _key, duration }) => (duration === PERMANENT ? [_key] : [_key, duration]));
    }
  }
  return found;
}
