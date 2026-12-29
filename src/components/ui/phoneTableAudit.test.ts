import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx$/.test(name) && !/\.(test|stories)\.tsx$/.test(name) ? [path] : [];
  });
}

function dataTableTags(src: string): string[] {
  return [...src.matchAll(/<DataTable(?=[\s/<>])/g)].map((match) => {
    let braces = 0;
    let generics = 0;
    let end = match.index + match[0].length;
    for (; end < src.length; end++) {
      const char = src[end];
      if (char === '{') braces++;
      else if (char === '}') braces--;
      else if (braces > 0) continue;
      else if (char === '<') generics++;
      else if (char === '>') {
        if (generics === 0) break;
        generics--;
      }
    }
    return src.slice(match.index, end);
  });
}

const avoidsLabelledStack = (tag: string) =>
  /responsive="table"|stackLayout=(?:"dense"|\{[^}]*'dense')/.test(tag);

const STILL_LABELLED: Record<string, number> = {
  'src/features/campaigns/TurnInBreakdown.tsx': 1,
  'src/features/communities/SharedBlueprintTable.tsx': 1,
  'src/features/market/VariationsTable.tsx': 1,
  'src/features/industry/ActiveJobsPanel.tsx': 1,
  'src/features/industry/ProductionLogPanel.tsx': 1,
  'src/features/industry/mineralSourcing/HubCompare.tsx': 1,
  'src/features/corp/moons/ExtractionsTab.tsx': 2,
  'src/features/corp/moons/LateNoticesTab.tsx': 1,
  'src/features/corp/moons/MoonDetail.tsx': 1,
  'src/features/corp/moons/MoonOwnerPage.tsx': 2,
  'src/features/corp/moons/MoonOwnerView.tsx': 1,
  'src/features/corp/moons/RefineriesTab.tsx': 1,
  'src/features/corp/moons/SharingTab.tsx': 1,
  'src/features/corp/moons/refineryPageParts.tsx': 1,
  'src/features/corp/srp/DoctrineFitsPanel.tsx': 1,
  'src/features/corp/vetting/VettingInvitesDialog.tsx': 1,
  'src/features/corp/vetting/VettingReport.tsx': 1,
  'src/features/corp/vetting/VettingSettingsView.tsx': 1,
  'src/features/fleets/CommunityFleetOpsTab.tsx': 1,
  'src/features/fleets/readiness/ShoppingListDialog.tsx': 1,
  'src/features/travel/report/AllShips.tsx': 1,
};

const NOT_SHOWN_AS_LABELLED_ON_A_PHONE: Record<string, number> = {
  'src/features/character/IskFlowChartBars.tsx': 1,
  'src/features/corp/CorpRoleAudit.tsx': 2,
  'src/features/corp/moons/MoonOwnersTable.tsx': 1,
  'src/features/corp/srp/HullRulesEditor.tsx': 1,
  'src/features/industry/BuildPlanCompare.tsx': 1,
  'src/features/industry/MarketWideOpportunitiesPanel.tsx': 1,
  'src/features/industry/MaterialsTable.tsx': 1,
  'src/features/industry/OpportunitiesPanel.tsx': 1,
  'src/features/industry/OwnedBlueprintsPanel.tsx': 1,
  'src/features/industry/ProductionProfitChart.tsx': 1,
  'src/features/industry/corpProjects/CorpProjectsPanel.tsx': 1,
  'src/features/industry/mineralSourcing/BuyTable.tsx': 1,
  'src/features/industry/mineralSourcing/CoverageTable.tsx': 1,
  'src/features/industry/mineralSourcing/OwnOreTable.tsx': 1,
  'src/features/market/OpenOrdersPanel.tsx': 1,
  'src/features/travel/GroupAllTime.tsx': 2,
  'src/features/travel/GroupCombat.tsx': 2,
  'src/features/travel/PilotListView.tsx': 1,
};

const found = Object.fromEntries(
  sourceFiles('src')
    .filter((file) => !/^src\/(components\/ui|storybook)\//.test(file))
    .map((file) => [
      file,
      dataTableTags(readFileSync(file, 'utf8')).filter((tag) => !avoidsLabelledStack(tag)).length,
    ])
    .filter(([, count]) => count !== 0)
);

describe('phone table source guard (DESIGN.md §4a)', () => {
  it('adds no DataTable that stacks into label and value pairs on a phone', () => {
    expect(found).toEqual({ ...STILL_LABELLED, ...NOT_SHOWN_AS_LABELLED_ON_A_PHONE });
  });
});
