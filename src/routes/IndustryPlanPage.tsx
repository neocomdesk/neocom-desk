import { VisitorSignInCard } from '@/app/VisitorSignInCard';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { OriginCrumb } from '@/components/OriginCrumb';
import { DataGate } from '@/components/DataGate';
import { Spinner, TabPanel } from '@/components/ui';
import { useIndustryWorkspace } from '@/features/industry/useIndustryWorkspace';
import { IndustryHeader } from '@/features/industry/IndustryHeader';
import { buildGroupsFor } from '@/features/industry/buildGroups';
import {
  INDUSTRY_TABS_ID,
  industryTabHref,
  type IndustryTab,
} from '@/features/industry/industryTabs';
import { bpcSourcingHref } from '@/features/bpcContracts/bpcSourcingUrl';
import { BuildPlanDetail } from '@/features/industry/BuildPlanDetail';
import { InventionPlanDetail } from '@/features/industry/InventionPlanDetail';
import { isInventionPlan } from '@/features/industry/inventionPlan';
import { applyBuildPlanChange, loadManufacturingPlans } from '@/features/industry/buildPlanStore';
import { ItemActionsProvider } from '@/features/market/ItemActionsProvider';
import { usePageItemActions } from '@/features/market/usePageItemActions';
import { useDocumentTitleName } from '@/app/documentTitleName';

export function IndustryPlanPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { planId } = useParams<{ planId: string }>();
  const workspace = useIndustryWorkspace();
  const {
    activeCharacterId,
    visitor,
    noActiveCharacter,
    catalog,
    catalogFailed,
    retryCatalog,
    pi,
    ownedBlueprints,
    modifiers,
    ownedStockSnapshot,
    corpOwnedStock,
    pricingInputs,
    blueprintsNeedsReauth,
  } = workspace;

  const planQuery = useLiveQuery(async () => {
    if (planId === undefined) return undefined;
    return { planId, plan: await db.buildPlans.get(planId) };
  }, [planId]);
  const planStale = planQuery !== undefined && planQuery.planId !== planId;
  const detailReady =
    workspace.hydrated &&
    !!catalog &&
    pricingInputs.hydrated &&
    planQuery !== undefined &&
    !planStale;

  const itemActions = usePageItemActions({ activeCharacterId: visitor ? null : activeCharacterId });

  const buildGroupId = planQuery?.plan?.buildGroupId;
  useDocumentTitleName(planQuery?.plan?.name);
  const groupMembers = useLiveQuery(async () => {
    if (buildGroupId === undefined) return [];
    return (await loadManufacturingPlans(activeCharacterId)).filter(
      (p) => p.buildGroupId === buildGroupId
    );
  }, [activeCharacterId, buildGroupId]);

  if (noActiveCharacter) return <Navigate to="/characters" replace />;

  if (!workspace.hydrated || planQuery === undefined) {
    return <Spinner block="page" label={t('common.loading')} />;
  }

  const plan = planQuery.plan;
  if (!planStale && (!plan || plan.characterId !== activeCharacterId)) {
    return <Navigate to={industryTabHref('plans')} replace />;
  }

  const groups = buildGroupsFor(workspace.buildGroups, activeCharacterId);
  const planGroup =
    plan?.buildGroupId === undefined
      ? null
      : (groups.find((g) => g.id === plan.buildGroupId) ?? null);
  const groupSnapshot = planGroup?.snapshot ?? null;

  return (
    <ItemActionsProvider page={itemActions}>
      <div className="mx-auto max-w-page space-y-4">
        <IndustryHeader
          activeCharacterId={activeCharacterId}
          visitor={visitor}
          activeTab="plans"
          onTabChange={(id) => navigate(industryTabHref(id as IndustryTab))}
          tabsActivation="manual"
          jobsOpenOnPhone={false}
          blueprintsNeedsReauth={blueprintsNeedsReauth}
        />

        <TabPanel tabsId={INDUSTRY_TABS_ID} tabId="plans" className="space-y-4">
          {planGroup && (
            <OriginCrumb to={`/industry/groups/${planGroup.id}`}>{planGroup.name}</OriginCrumb>
          )}
          <DataGate
            status={catalogFailed ? 'failed' : !detailReady ? 'busy' : 'ok'}
            title={t('industry.catalogUnavailable')}
            hint={
              ownedBlueprints.length > 0 ? t('industry.catalogUnavailableOwnedHint') : undefined
            }
            onRetry={retryCatalog}
            resetKey={activeCharacterId}
          >
            {catalog && detailReady && plan && isInventionPlan(plan) && (
              <InventionPlanDetail
                key={plan.id}
                plan={plan}
                catalog={catalog}
                ownedBlueprints={ownedBlueprints}
                ownedStockSnapshot={ownedStockSnapshot}
                corpOwnedStock={corpOwnedStock}
                pi={pi}
                pricingInputs={pricingInputs}
                modifiers={modifiers}
                onChange={(change) => void applyBuildPlanChange(plan.id, change)}
              />
            )}
            {catalog && detailReady && plan && !isInventionPlan(plan) && (
              <BuildPlanDetail
                key={plan.id}
                plan={plan}
                catalog={catalog}
                pi={pi}
                ownedBlueprints={ownedBlueprints}
                modifiers={modifiers}
                ownedStockSnapshot={ownedStockSnapshot}
                corpOwnedStock={corpOwnedStock}
                pricingInputs={pricingInputs}
                onChange={(change) => void applyBuildPlanChange(plan.id, change)}
                groupSnapshot={groupSnapshot}
                group={planGroup}
                groupMembers={
                  planGroup
                    ? groupMembers?.filter((p) => p.buildGroupId === planGroup.id)
                    : undefined
                }
                onSearchBpcSourcing={(typeId) => navigate(bpcSourcingHref(typeId))}
              />
            )}
          </DataGate>
        </TabPanel>
        {visitor && <VisitorSignInCard>{t('industry.visitorJobs')}</VisitorSignInCard>}
      </div>
    </ItemActionsProvider>
  );
}
