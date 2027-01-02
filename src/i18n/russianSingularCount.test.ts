import { describe, expect, it } from 'vitest';
import { ratchet } from '@/test/sourceRatchet';
import ru from './locales/ru.json';
import { flatten, type LocaleTree } from './localeParity';

const PLANETARY_INDUSTRY = /^pi(\.|[A-Z])/;
const COUNT = /\{\{count\b/;

function oneFormsWithoutCount(tree: LocaleTree): string[] {
  return [...flatten(tree)]
    .filter(([key, text]) => key.endsWith('_one') && !COUNT.test(text))
    .map(([key]) => key.replace(/_one$/, ''))
    .filter((key) => !PLANETARY_INDUSTRY.test(key));
}

const NUMBER_IN_ANOTHER_PLACEHOLDER = [
  'overview.widgets.data.routeSafety.secondary',
  'overview.widgets.data.routeSafety.secondaryUnread',
  'widgetCharts.common.routeSafety.summary',
  'placeInfo.system.barsLabel',
  'travel.kills.count',
  'travel.kills.at',
  'travel.kills.elsewhere',
  'travel.kills.modal.summary',
  'fittings.stats.support.kind.warpDisruption',
  'fittings.improve.convert.counts',
  'industry.stockRuns.covers',
  'industry.stockRuns.coversLimited',
  'industry.jobsOfRuns',
  'industry.jobsOfUpToRuns',
  'industry.layout.runs',
  'industry.jobOfferBody',
  'characters.achievement.points',
  'overview.widgets.factionWarfare.killsWeek',
  'miningTax.detail.breakdown.toBuyAtLeast',
  'notifications.fired.stockBelowTarget.bodyHangar',
  'notifications.fired.stockBelowTarget.bodyHangarJobs',
  'notifications.fired.stockBelowTarget.bodyJobs',
  'market.orderDetail.filled',
  'market.hauling.itemDetail.sellsInDays',
  'market.hauling.itemDetail.planUnits',
  'market.itemFacts.stockValue',
  'market.quickbar.vsPaid.tooltip',
  'market.appraisal.sellPlan.reprocessedHint',
  'market.itemDetail.usedInTitle',
  'market.sideSummary.units',
  'corp.structures.fuelPlan.total',
  'corp.structures.fuelPlan.inHangars',
  'corp.structures.fuelPlan.toBuy',
  'corp.structures.fuelPlan.copyLine',
  'corp.structures.fuelPlan.copyTotal',
  'corp.roles.holdersSummary',
  'publicInfo.memberCorporationsCount',
  'travel.starMap.jumpDrive.isotopes',
  'travel.starMap.trip.jumps',
  'travel.battle.pilots',
  'travel.battle.pilotsSeen',
  'travel.battle.ships',
  'travel.battle.pods',
  'travel.battle.groups',
  'travel.battle.kills',
  'travel.battle.finalBlows',
  'travel.jumpDrive.fuelValue',
  'vetting.asks.ageDays',
  'vetting.asks.characters',
  'vetting.data.allRows',
  'vetting.data.missingRows',
  'vetting.data.noMatchHint',
  'vetting.dataWeRead.total',
];

const NUMBER_SHOWN_BESIDE_THE_UNIT = [
  'industry.jobsRunsUnit',
  'industry.ownedBlueprintsRunsSuffix',
  'industry.hero.runsUnit',
  'overview.widgets.data.routeSafety.unit',
  'overview.widgets.data.kills.unit',
  'overview.widgets.militaryCampaigns.objectivesComplete',
  'overview.widgets.factionWarfare.unit',
  'overview.widgets.mercenaryDens.unit',
  'overview.widgets.mercenaryDens.reinforcedUnit',
  'overview.widgets.mercenaryDens.operationsUnit',
  'overview.widgets.structures.needAttention',
  'overview.widgets.moonChunks.minable',
  'overview.widgets.incursions.jumpsAway',
  'overview.widgets.corpSovereignty.unit',
  'overview.widgets.corpCustomsOffices.unit',
  'overview.widgets.corpOrders.unit',
  'overview.widgets.corpMembers.unit',
  'overview.widgets.corpInactive.unit',
  'overview.widgets.corpRoleAudit.unit',
  'overview.widgets.corpKills.unit',
  'overview.widgets.corpAssets.unit',
  'overview.widgets.corpSrp.unit',
  'overview.widgets.corpLosses.unit',
  'assets.movePlan.tripsLabel',
  'assets.movePlan.characters',
  'assets.movePlan.ships',
  'assets.movePlan.haul.jumpUnit',
  'market.jumpsWord',
  'settings.travel.podKillsSuffix',
  'travel.sovRaids.unit',
  'travel.sovRaids.near.unit',
  'travel.thera.jumpsUnit',
  'stockTargets.markets.itemsAffix',
  'fleets.stats.opsSuffix',
  'fleets.stats.opsIn90',
  'fleets.stats.pilotsOnAverage',
];

const TRUE_FOR_ANY_NUMBER = [
  'overview.widgets.factionWarfare.emptyMessage',
  'communities.removeSharedOption',
  'widgetCharts.common.marketTrend.noteNoHistory',
  'widgetCharts.common.marketTrend.noteFailed',
  'survey.expandedCheck',
  'miningTax.entryEdit.save',
  'mail.emptyFolderTitle',
  'mail.emptyFolderCachedTitle',
  'mail.emptyFolderLoadedTitle',
  'mail.deleteBody',
  'settings.deviceDeleteLeaveFailed',
  'settings.deviceDeleteUnpurged',
  'travel.pilot.recent.lossSummary.unpriced',
  'srp.officer.mail.approvedIntro',
  'srp.officer.mail.rejectedIntro',
  'srp.officer.mail.rejectedOutro',
  'vetting.summary.yours',
  'vetting.report.didNotShare',
];

const NEVER_REACHES_21 = [
  'fittings.crystalGuide.hint',
  'fittings.capGuide.hint',
  'fittings.chargePicker.changeChargeGroup',
  'fittings.whatToTrain.upgrades.swap',
  'fittings.improve.swap',
  'fittings.improve.mutatedUnflyable',
  'fittings.improve.makeover.become',
  'fittings.improve.makeover.splitInto',
  'fittings.improve.makeover.rowName',
  'fittings.improve.fill',
  'industry.fitImportLine',
  'campaigns.turnIn.lpBlock',
  'market.hauling.loop.skipped.earnsLess',
  'market.hauling.loop.skipped.noRoute',
  'travel.bridges.pasteError.unknown',
  'vetting.checks.watchlistHistory.finding',
  'vetting.status.reasons',
];

describe('Russian one form', () => {
  it('is also the form for 21 and 31, not only 1', () => {
    const plural = new Intl.PluralRules('ru');
    expect([1, 11, 21, 31, 101].map((n) => plural.select(n))).toEqual([
      'one',
      'many',
      'one',
      'one',
      'one',
    ]);
  });

  it('is reported when it drops the count', () => {
    expect(
      oneFormsWithoutCount({ mail: { gone_one: 'Письмо удалено', kept_one: '{{count}} письмо' } })
    ).toEqual(['mail.gone']);
  });
});

ratchet('Russian one forms without {{count}}', oneFormsWithoutCount(ru as LocaleTree), [
  ...NUMBER_IN_ANOTHER_PLACEHOLDER,
  ...NUMBER_SHOWN_BESIDE_THE_UNIT,
  ...TRUE_FOR_ANY_NUMBER,
  ...NEVER_REACHES_21,
]);
