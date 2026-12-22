import { describe, expect, it } from 'vitest';
import { SRP_TABS } from './srpTabs';
import { SRP_VIEWS } from './srpViews';

const idsFor = (who: { canManageSrp: boolean; srpOn: boolean; isDirector?: boolean }) =>
  SRP_VIEWS.filter((view) => view.visible({ isDirector: true, ...who })).map((view) => view.id);

describe('SRP_VIEWS (officer /corp/srp)', () => {
  it('has a tab for every view, and no player view', () => {
    expect(SRP_TABS.tabs.map((tab) => tab.id)).toEqual(['queue', 'detected', 'settings']);
    expect(SRP_VIEWS.map((view) => view.id)).toEqual(['queue', 'detected', 'settings']);
  });

  it('shows an officer Detected losses with or without SRP, and the Queue only where SRP is on', () => {
    expect(idsFor({ canManageSrp: true, srpOn: true })).toEqual(['queue', 'detected', 'settings']);
    expect(idsFor({ canManageSrp: true, srpOn: false })).toEqual(['detected', 'settings']);
  });

  it('hides Settings from an Accountant once the Queue exists, but not where SRP is off', () => {
    expect(idsFor({ canManageSrp: true, srpOn: true, isDirector: false })).toEqual([
      'queue',
      'detected',
    ]);
    expect(idsFor({ canManageSrp: true, srpOn: false, isDirector: false })).toEqual([
      'detected',
      'settings',
    ]);
  });

  it('shows a pilot who is no officer nothing', () => {
    expect(idsFor({ canManageSrp: false, srpOn: true })).toEqual([]);
    expect(idsFor({ canManageSrp: false, srpOn: false })).toEqual([]);
  });
});
