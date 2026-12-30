import { describe, expect, it } from 'vitest';
import { bakeSkinLicences } from './skinLicences.mjs';

const skin = (_key, skinMaterialID, types, visibleTranquility = true) => ({
  _key,
  skinMaterialID,
  types,
  visibleTranquility,
});
const licence = (_key, skinID, duration = -1) => ({ _key, skinID, duration });

const bake = (skins, licences, unpublished = []) =>
  bakeSkinLicences({
    skins,
    licences,
    skinMaterials: [
      { _key: 1, materialSetID: 31 },
      { _key: 2, materialSetID: 32 },
      { _key: 3, materialSetID: 31 },
    ],
    types: licences.map(({ _key }) => ({ _key, published: !unpublished.includes(_key) })),
  });

describe('bakeSkinLicences', () => {
  it('lists the permanent licences of each hull and material set, without the timed ones', () => {
    expect(
      bake(
        [skin(5, 1, [641, 642]), skin(6, 2, [641])],
        [licence(100, 5), licence(101, 5, 30), licence(102, 6)]
      )
    ).toEqual({ 641: { 31: [[100]], 32: [[102]] }, 642: { 31: [[100]] } });
  });

  it('joins the SKINs that look the same on a hull', () => {
    expect(
      bake([skin(5, 1, [641]), skin(9, 3, [641])], [licence(101, 9), licence(100, 5)])
    ).toEqual({ 641: { 31: [[100], [101]] } });
  });

  it('keeps timed licences, with their days, only when no permanent one exists', () => {
    expect(bake([skin(5, 1, [641])], [licence(101, 5, 30), licence(100, 5, 7)])).toEqual({
      641: {
        31: [
          [100, 7],
          [101, 30],
        ],
      },
    });
  });

  it('leaves out unpublished licences, SKINs of the Chinese server and unknown materials', () => {
    expect(
      bake(
        [skin(5, 1, [641]), skin(6, 2, [641], false), skin(7, 99, [641])],
        [licence(100, 5), licence(101, 6), licence(102, 7), licence(103, 404)],
        [100]
      )
    ).toEqual({});
  });
});
