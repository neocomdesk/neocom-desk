import { describe, expect, it } from 'vitest';
import { linkedOfficeIds, officeStock } from './customsOfficeStock';

const OFFICE = 1_090_000_000_103;
const OTHER_OFFICE = 1_090_000_000_104;
const ROBOTICS = 9848;
const COOLANT = 9832;

const asset = (locationId: number, typeId: number, quantity: number) => ({
  location_id: locationId,
  type_id: typeId,
  quantity,
});

describe('linkedOfficeIds', () => {
  it('names only the offices linked to the planet asked for', () => {
    const links = { [OFFICE]: 40009077, [OTHER_OFFICE]: 40009080 };
    expect(linkedOfficeIds(links, 40009077)).toEqual([OFFICE]);
    expect(linkedOfficeIds(links, 40009082)).toEqual([]);
  });
});

describe('officeStock', () => {
  it('adds stacks of one type together and leaves other places out', () => {
    expect(
      officeStock(
        [
          asset(OFFICE, ROBOTICS, 1000),
          asset(OFFICE, COOLANT, 50),
          asset(OFFICE, ROBOTICS, 200),
          asset(OTHER_OFFICE, ROBOTICS, 7),
        ],
        [OFFICE]
      )
    ).toEqual([
      { typeId: ROBOTICS, units: 1200 },
      { typeId: COOLANT, units: 50 },
    ]);
  });

  it('is empty for an office that no longer holds anything', () => {
    expect(officeStock([asset(OTHER_OFFICE, ROBOTICS, 7)], [OFFICE])).toEqual([]);
  });
});
