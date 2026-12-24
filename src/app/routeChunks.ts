import type { ComponentType } from 'react';
import type { AppRoutePath } from './routeScopes';
import { staleBuildRecoveryOutcome } from './staleBuildState';

type RouteModule = { default: ComponentType };

export function named<M extends Record<K, unknown>, K extends keyof M & string>(
  importer: () => Promise<M>,
  key: K
): () => Promise<{ default: M[K] }> {
  return () => guarded(importer).then((m) => ({ default: m[key] }));
}

class RouteChunkUnavailableError extends Error {
  constructor() {
    super('Route chunk unavailable');
    this.name = 'RouteChunkUnavailableError';
  }
}

export function guarded<M>(importer: () => Promise<M | undefined>): Promise<M> {
  return importer().then((m) => {
    if (m) return m;
    const recovery = staleBuildRecoveryOutcome();
    return (recovery ?? Promise.resolve(false)).then((reloading) => {
      if (reloading) return new Promise<never>(() => {});
      throw new RouteChunkUnavailableError();
    });
  });
}

const DYNAMIC_IMPORT_FAILURE = /dynamically imported module|importing a module script failed/i;

export function isRouteChunkFailure(error: unknown): boolean {
  if (error instanceof RouteChunkUnavailableError) return true;
  return error instanceof TypeError && DYNAMIC_IMPORT_FAILURE.test(error.message);
}

export interface RememberedLoader<P extends object = object> {
  (): Promise<{ default: ComponentType<P> }>;
  peek(): ComponentType<P> | undefined;
}

export function remembered<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> }>
): RememberedLoader<P> {
  let pending: Promise<{ default: ComponentType<P> }> | undefined;
  let loaded: ComponentType<P> | undefined;
  const load = () =>
    (pending ??= loader().then(
      (module) => {
        loaded = module.default;
        return module;
      },
      (error: unknown) => {
        pending = undefined;
        throw error;
      }
    ));
  return Object.assign(load, { peek: () => loaded });
}

export const loadLayout = remembered(named(() => import('./Layout'), 'Layout'));
export const loadOverview = remembered(named(() => import('@/routes/Overview'), 'Overview'));
export const loadCharacters = named(() => import('@/routes/Characters'), 'Characters');
export const loadSkills = named(() => import('@/routes/Skills'), 'Skills');
export const loadSkillPlans = named(() => import('@/routes/SkillPlans'), 'SkillPlans');
export const loadSkillPlanEditor = named(
  () => import('@/routes/SkillPlanEditor'),
  'SkillPlanEditor'
);
export const loadSkillCertificates = named(
  () => import('@/routes/SkillCertificates'),
  'SkillCertificates'
);
export const loadBpcContracts = named(() => import('@/routes/BpcContracts'), 'BpcContracts');
export const loadIndustry = named(() => import('@/routes/Industry'), 'Industry');
export const loadIndustryPlanPage = named(
  () => import('@/routes/IndustryPlanPage'),
  'IndustryPlanPage'
);
export const loadIndustryGroupPage = named(
  () => import('@/routes/IndustryGroupPage'),
  'IndustryGroupPage'
);
export const loadShips = named(() => import('@/routes/Ships'), 'Ships');
export const loadFittingCompare = named(() => import('@/routes/FittingCompare'), 'FittingCompare');
export const loadCorp = named(() => import('@/routes/Corp'), 'Corp');
export const loadCorpMembers = named(() => import('@/routes/CorpMembers'), 'CorpMembers');
export const loadCorpAssets = named(() => import('@/routes/CorpAssets'), 'CorpAssets');
export const loadCorpStructures = named(() => import('@/routes/CorpStructures'), 'CorpStructures');
export const loadCorpWallet = named(() => import('@/routes/CorpWallet'), 'CorpWallet');
export const loadCorpMoons = named(() => import('@/routes/CorpMoons'), 'CorpMoons');
export const loadCorpSrp = named(() => import('@/routes/CorpSrp'), 'CorpSrp');
export const loadSrp = named(() => import('@/routes/Srp'), 'Srp');
export const loadCorpVetting = named(() => import('@/routes/CorpVetting'), 'CorpVetting');
export const loadVettingRequest = named(() => import('@/routes/VettingRequest'), 'VettingRequest');
export const loadApply = named(() => import('@/routes/Apply'), 'Apply');
export const loadMarket = named(() => import('@/routes/Market'), 'Market');
export const loadWallet = named(() => import('@/routes/Wallet'), 'Wallet');
export const loadMoonMiningTax = named(() => import('@/routes/MoonMiningTax'), 'MoonMiningTax');
export const loadLoyaltyStore = named(() => import('@/routes/LoyaltyStore'), 'LoyaltyStore');
export const loadClones = named(() => import('@/routes/Clones'), 'Clones');
export const loadPlanetaryIndustry = named(
  () => import('@/routes/PlanetaryIndustry'),
  'PlanetaryIndustry'
);
export const loadAssets = named(() => import('@/routes/Assets'), 'Assets');
export const loadMail = named(() => import('@/routes/Mail'), 'Mail');
export const loadCalendar = named(() => import('@/routes/Calendar'), 'Calendar');
export const loadFleets = named(() => import('@/routes/Fleets'), 'Fleets');
export const loadFleetStats = named(() => import('@/routes/FleetStats'), 'FleetStats');
export const loadFleetPayouts = named(() => import('@/routes/FleetPayouts'), 'FleetPayouts');
export const loadFleetOpPage = named(() => import('@/routes/FleetOpPage'), 'FleetOpPage');
export const loadSharedFleetOp = named(() => import('@/routes/SharedFleetOp'), 'SharedFleetOp');
export const loadContracts = named(() => import('@/routes/Contracts'), 'Contracts');
export const loadCommunities = named(() => import('@/routes/Communities'), 'Communities');
export const loadContacts = named(() => import('@/routes/Contacts'), 'Contacts');
export const loadTravel = named(() => import('@/routes/Travel'), 'Travel');
export const loadEmploymentHistory = named(
  () => import('@/routes/EmploymentHistory'),
  'EmploymentHistory'
);
export const loadSettings = named(() => import('@/routes/Settings'), 'Settings');
export const loadHelp = named(() => import('@/routes/Help'), 'Help');
export const loadSharedStarMap = named(
  () => import('@/features/travel/starMap/PublicStarMap'),
  'PublicStarMap'
);
export const loadFittingShared = named(() => import('@/routes/FittingShared'), 'FittingShared');
export const loadCommunityJoin = named(() => import('@/routes/CommunityJoin'), 'CommunityJoin');
export const loadSurveyStart = named(() => import('@/routes/SurveyStart'), 'SurveyStart');
export const loadPublicAppraisal = named(
  () => import('@/routes/PublicAppraisal'),
  'PublicAppraisal'
);
export const loadPublicDscan = named(() => import('@/routes/PublicScan'), 'PublicDscan');
export const loadPublicLocal = named(() => import('@/routes/PublicScan'), 'PublicLocal');
export const loadSharedLink = named(() => import('@/routes/SharedLink'), 'SharedLink');
export const loadCorpTaxBookVerify = named(
  () => import('@/routes/CorpTaxBookVerify'),
  'CorpTaxBookVerify'
);
export const loadDiscordLink = named(() => import('@/routes/DiscordLink'), 'DiscordLink');
export const loadCorpTaxBookRemoveNow = named(
  () => import('@/routes/CorpTaxBookRemoveNow'),
  'CorpTaxBookRemoveNow'
);
export const loadErrorProbe = named(() => import('@/routes/ErrorProbe'), 'ErrorProbe');

const PRELOADERS: Record<AppRoutePath, () => Promise<RouteModule>> = {
  '/characters': loadCharacters,
  '/overview': loadOverview,
  '/alerts': loadOverview,
  '/skills': loadSkillPlans,
  '/skills/trained': loadSkills,
  '/skills/compare': loadSkills,
  '/skills/plans': loadSkillPlans,
  '/skills/plans/:planId': loadSkillPlanEditor,
  '/skills/certificates': loadSkillCertificates,
  '/industry': loadIndustry,
  '/industry/plans/:planId': loadIndustryPlanPage,
  '/industry/groups/:groupId': loadIndustryGroupPage,
  '/ships': loadShips,
  '/ships/fittings/compare': loadFittingCompare,
  '/market': loadMarket,
  '/wallet': loadWallet,
  '/wallet/lp-store': loadLoyaltyStore,
  '/wallet/lp-store/:corporationId': loadLoyaltyStore,
  '/wallet/loyalty': loadLoyaltyStore,
  '/wallet/loyalty/:corporationId': loadLoyaltyStore,
  '/mining': loadMoonMiningTax,
  '/clones': loadClones,
  '/planetary-industry': loadPlanetaryIndustry,
  '/planetary-industry/advisor': loadPlanetaryIndustry,
  '/employment-history': loadEmploymentHistory,
  '/corp': loadCorp,
  '/corp/members': loadCorpMembers,
  '/corp/wallet': loadCorpWallet,
  '/corp/assets': loadCorpAssets,
  '/corp/structures': loadCorpStructures,
  '/corp/moons': loadCorpMoons,
  '/corp/srp': loadCorpSrp,
  '/srp': loadSrp,
  '/corp/vetting': loadCorpVetting,
  '/vetting': loadVettingRequest,
  '/corp/assets/*': loadCorpAssets,
  '/assets': loadAssets,
  '/mail': loadMail,
  '/calendar': loadCalendar,
  '/fleets': loadFleets,
  '/fleets/stats': loadFleetStats,
  '/fleets/payouts': loadFleetPayouts,
  '/fleets/:opId': loadFleetOpPage,
  '/communities': loadCommunities,
  '/contracts': loadContracts,
  '/bpc-contracts': loadBpcContracts,
  '/contacts': loadContacts,
  '/travel': loadTravel,
  '/pilot-lookup': loadTravel,
  '/battle/:system/:when': loadTravel,
  '/settings': loadSettings,
  '/settings/shortcuts': loadHelp,
  '/settings/faq': loadHelp,
  '/settings/help': loadHelp,
  '/help': loadHelp,
};

export function preloadRouteChunk(path: AppRoutePath): void {
  preloadChunk(PRELOADERS[path]);
}

export function preloadChunk(load: () => Promise<unknown>): void {
  void load().catch(() => {});
}

export function preloadFrom(loaders: Record<string, () => Promise<unknown>>): (id: string) => void {
  return (id) => {
    if (Object.hasOwn(loaders, id)) preloadChunk(loaders[id]);
  };
}

export function routePathFor(pathname: string): AppRoutePath | null {
  const segments = pathname.split('/').filter(Boolean);
  let best: { path: AppRoutePath; score: number } | null = null;
  for (const path of Object.keys(PRELOADERS) as AppRoutePath[]) {
    const pattern = path.split('/').filter((part) => part !== '' && part !== '*');
    if (!pattern.every((part, i) => (part.startsWith(':') ? i in segments : part === segments[i])))
      continue;
    const score = pattern.reduce((sum, part) => sum + (part.startsWith(':') ? 2 : 3), 0);
    if (best === null || score > best.score) best = { path, score };
  }
  return best?.path ?? null;
}

export const FITTING_EDITOR_PATH = '/ships/fittings/edit';

function afterNextPaint(run: () => void): void {
  requestAnimationFrame(() => setTimeout(run));
}

function preloadPage(route: AppRoutePath, pathname: string): void {
  preloadRouteChunk(route);
  if (pathname.replace(/\/$/, '') !== FITTING_EDITOR_PATH) return;
  preloadChunk(() =>
    import('@/features/fittings/warmFittingEditor').then((m) => m.warmFittingEditor())
  );
}

export function preloadSignedInShell(pathname: string): void {
  const route = routePathFor(pathname) ?? '/overview';
  if (PRELOADERS[route] === loadOverview) {
    preloadChunk(loadLayout);
    preloadPage(route, pathname);
    return;
  }
  preloadChunk(async () => {
    await loadLayout();
    afterNextPaint(() => preloadPage(route, pathname));
  });
}
