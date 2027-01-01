import { describe, expect, it } from 'vitest';
import { orderActions, pageActionFor } from './entityActions';

const ship = ['info', 'market', 'fit', 'assets', 'corpAssets', 'build'] as const;

describe('pageActionFor', () => {
  it.each([
    ['/assets', 'assets'],
    ['/assets/60003760', 'assets'],
    ['/corp/assets', 'corpAssets'],
    ['/market/browser', 'market'],
    ['/market/appraisal', 'market'],
    ['/industry', 'build'],
    ['/industry/plans/abc', 'build'],
    ['/industry/groups/abc', 'build'],
    ['/ships/fittings', 'fit'],
    ['/ships/tree', 'fit'],
    ['/market/lp-store', null],
    ['/industry/jobs', null],
    ['/overview', null],
    ['/login', null],
  ])('%s gives %s', (path, action) => {
    expect(pageActionFor(path)).toBe(action);
  });
});

describe('orderActions', () => {
  it('falls back to Fit for a ship and Show info for an item', () => {
    expect(orderActions(ship, { kind: 'ship', setting: 'auto', page: null })[0]).toBe('fit');
    expect(orderActions(['market', 'info'], { kind: 'item', setting: 'auto', page: null })[0]).toBe(
      'info'
    );
  });

  it('puts the page action first', () => {
    expect(orderActions(ship, { kind: 'ship', setting: 'auto', page: 'corpAssets' })[0]).toBe(
      'corpAssets'
    );
  });

  it('lets the setting beat the page', () => {
    expect(orderActions(ship, { kind: 'ship', setting: 'market', page: 'assets' })[0]).toBe(
      'market'
    );
  });

  it('skips a setting or page action the row does not have', () => {
    expect(
      orderActions(['info', 'market'], { kind: 'item', setting: 'build', page: 'assets' })
    ).toEqual(['info', 'market']);
  });

  it('keeps the other actions in one fixed order', () => {
    expect(orderActions(ship, { kind: 'ship', setting: 'auto', page: 'build' })).toEqual([
      'build',
      'fit',
      'info',
      'market',
      'assets',
      'corpAssets',
    ]);
  });
});
