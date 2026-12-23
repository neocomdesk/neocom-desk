import { describe, it, expect } from 'vitest';
import {
  parsePiProduct,
  piColonyHref,
  piColoniesPlanetHref,
  piColoniesHref,
  piPlanColonyHref,
  piPlanHref,
  piPlanProductHref,
  hrefWithout,
  hrefWithoutPiPlanet,
  MAP_ONLY_PARAMS,
  parsePiPlanet,
  piProductHref,
  productNavigation,
} from './piPlanLink';

describe('piPlanHref', () => {
  it('opens the planner on that type from anywhere else', () => {
    expect(piPlanHref(9832, '/industry', '?x=1')).toBe('/planetary-industry/plan?type=9832');
  });

  it('from another PI tab keeps the goals and unticked colonies', () => {
    expect(piPlanHref(9848, '/planetary-industry/map', '?goals=9832%3A200&product=3')).toBe(
      '/planetary-industry/plan?goals=9832%3A200&type=9848'
    );
  });

  it('on the planner itself keeps the current plan and adds the type to it', () => {
    expect(piPlanHref(9848, '/planetary-industry/plan', '?goals=9832%3A200&off=4')).toBe(
      '/planetary-industry/plan?goals=9832%3A200&off=4&type=9848'
    );
  });
});

describe('links between Plan and Colonies', () => {
  it('keep the goals and unticked colonies', () => {
    const search = '?goals=9832%3A200&off=4&q=x&product=3';
    expect(piColoniesHref(search)).toBe('/planetary-industry/colonies?goals=9832%3A200&off=4');
    expect(piPlanColonyHref('Hek VIII', 1, search)).toBe(
      '/planetary-industry/plan?goals=9832%3A200&off=4#plan-hek-viii'
    );
  });

  it('carry no query when there is none to keep', () => {
    expect(piColoniesHref('')).toBe('/planetary-industry/colonies');
    expect(piPlanColonyHref(null, 7, '')).toBe('/planetary-industry/plan#plan-planet-7');
  });
});

describe('piPlanProductHref', () => {
  it('keeps the goals and unticked colonies and adds the product', () => {
    expect(piPlanProductHref(9848, '?goals=9832%3A200&off=4&product=9848&q=x&planet=2')).toBe(
      '/planetary-industry/plan?goals=9832%3A200&off=4&type=9848'
    );
    expect(piPlanProductHref(9848, '')).toBe('/planetary-industry/plan?type=9848');
  });
});

describe('piColoniesPlanetHref', () => {
  it('moves an old Map planet link to Colonies, keeping the plan', () => {
    expect(piColoniesPlanetHref('?planet=4&product=9832&off=2')).toBe(
      '/planetary-industry/colonies?planet=4&off=2'
    );
  });
});

describe('piColonyHref', () => {
  it('opens that colony on the Colonies tab', () => {
    expect(piColonyHref(40001)).toBe('/planetary-industry/colonies?colony=40001');
  });
});

describe('piProductHref', () => {
  it("opens the Map tab with that product's drawer open", () => {
    expect(piProductHref(2393, '')).toBe('/planetary-industry/map?product=2393');
  });

  it("keeps the page's other params, so the tabs keep the plan", () => {
    expect(piProductHref(2393, '?goals=9832%3A200&off=4')).toBe(
      '/planetary-industry/map?goals=9832%3A200&off=4&product=2393'
    );
  });

  it('replaces an open product and drops a goal seed, an open colony and Show info', () => {
    expect(
      piProductHref(2393, '?product=9832&type=9848&colony=4&info=character-1&planet=7&q=x')
    ).toBe('/planetary-industry/map?q=x&product=2393');
  });
});

describe('parsePiProduct', () => {
  it('reads a positive whole type id', () => {
    expect(parsePiProduct('?product=2393')).toBe(2393);
  });

  it.each(['', '?product=', '?product=abc', '?product=-4', '?product=1.5', '?product=0'])(
    'ignores %s',
    (search) => {
      expect(parsePiProduct(search)).toBeNull();
    }
  );
});

describe('productNavigation', () => {
  const MAP = '/planetary-industry/map';
  it('pushes with no marker from Plan or Colonies, so Close stays on the Map', () => {
    expect(
      productNavigation({ pathname: '/planetary-industry/plan', search: '', state: null })
    ).toEqual({ replace: false, state: null });
  });

  it('pushes on the Map when no drawer is open', () => {
    expect(productNavigation({ pathname: MAP, search: '?goals=1', state: null })).toEqual({
      replace: false,
      state: null,
    });
  });

  it('replaces, keeping the entry state, when a product is already open', () => {
    const state = { from: 'somewhere' };
    expect(productNavigation({ pathname: MAP, search: '?product=2393', state })).toEqual({
      replace: true,
      state,
    });
  });
});

describe('planet drawer addressing', () => {
  it('parses a positive whole id and nothing else', () => {
    expect(parsePiPlanet('?planet=40000001')).toBe(40000001);
    expect(parsePiPlanet('')).toBeNull();
    expect(parsePiPlanet('?planet=abc')).toBeNull();
    expect(parsePiPlanet('?planet=0')).toBeNull();
    expect(parsePiPlanet('?planet=-4')).toBeNull();
  });

  it('drops only planet from a location', () => {
    expect(
      hrefWithoutPiPlanet({
        pathname: '/planetary-industry/map',
        search: '?planet=4&off=2',
        hash: '#x',
      })
    ).toBe('/planetary-industry/map?off=2#x');
    expect(
      hrefWithoutPiPlanet({ pathname: '/planetary-industry/map', search: '?planet=4', hash: '' })
    ).toBe('/planetary-industry/map');
  });

  it('drops the Map-only product, keeping ?planet= for Colonies', () => {
    expect(
      hrefWithout(
        { pathname: '/planetary-industry/plan', search: '?planet=4&product=9832&off=2', hash: '' },
        MAP_ONLY_PARAMS
      )
    ).toBe('/planetary-industry/plan?planet=4&off=2');
  });
});
