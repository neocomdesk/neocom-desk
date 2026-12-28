export const SITE = 'https://neocomdesk.com';

export const SEARCH_PAGES = {
  '/market/browser': {
    title: 'EVE Online market browser: live prices and orders',
    headline: ['Market browser.', 'Every region.'],
    description:
      'Search any EVE Online item and see live sell and buy orders, price history and how many jumps away each order is. Free, no login needed.',
  },
  '/market/appraisal': {
    title: 'EVE Online appraisal: price loot, cargo and fits',
    headline: ['Paste your loot.', 'Get the price.'],
    description:
      'Paste a cargo scan, loot list or ship fit from EVE Online and get its buy and sell value at a trade hub. Free, no login needed.',
  },
  '/market/hauling': {
    title: 'EVE Online hauling: find profitable trade routes',
    headline: ['What to haul.', 'Where to sell.'],
    description:
      'Find EVE Online items worth hauling between trade hubs, with profit after fees. Free, no login needed.',
  },
  '/industry/plans': {
    title: 'EVE Online industry calculator: build cost and profit',
    headline: ['Is it worth', 'building today?'],
    description:
      'Pick an EVE Online blueprint and see materials, job costs and profit at current prices. Plan a build without logging in.',
  },
  '/industry/opportunities': {
    title: 'EVE Online manufacturing: most profitable items to build',
    headline: ['What to build.', 'Ranked by profit.'],
    description:
      'Rank EVE Online items by manufacturing profit at current market prices, then turn one into a build plan. Free, no login needed.',
  },
  '/industry/sourcing': {
    title: 'EVE Online blueprint copies for sale in public contracts',
    headline: ['Find blueprint', 'copies for sale.'],
    description:
      'Search blueprint copies sold in EVE Online public contracts and compare runs, efficiency and price. Free, no login needed.',
  },
  '/ships/fittings': {
    title: 'EVE Online ship fitting tool in your browser',
    headline: ['Fit your ship.', 'In your browser.'],
    description:
      'Paste or build an EVE Online ship fit and see its damage, tank, speed, capacitor and price. Works on desktop and phone, no login needed.',
  },
  '/ships/tree': {
    title: 'EVE Online ship tree: every hull by faction',
    headline: ['Every hull.', 'By faction.'],
    description:
      'Browse the EVE Online ship tree by faction and class, then open a hull to fit it. Free, no login needed.',
  },
  '/skills/plans': {
    title: 'EVE Online skill planner: training time and plans',
    headline: ['Plan your skills.', 'See the time.'],
    description:
      'Build or paste an EVE Online skill plan, start from a CCP Certified Plan and see how long it takes to train. Free, no login needed.',
  },
  '/planetary-industry/plan': {
    title: 'EVE Online planetary industry planner (PI)',
    headline: ['Plan your PI.', 'Chain by chain.'],
    description:
      'Plan EVE Online planetary industry: pick a product and see what to extract, what to make and which planets you need. No login needed.',
  },
  '/planetary-industry/map': {
    title: 'EVE Online planet map for planetary industry',
    headline: ['See the planets', 'in a system.'],
    description:
      'Pick an EVE Online system and see its planets and their types before you set up planetary industry. No login needed.',
  },
  '/travel/route': {
    title: 'EVE Online route planner with gate kills',
    headline: ['Plan the route.', 'Check the gates.'],
    description:
      'Plan an EVE Online route and check recent kills on the way before you undock. Free, no login needed.',
  },
  '/travel/map': {
    title: 'EVE Online star map: kills, jumps and sovereignty',
    headline: ['New Eden', 'at a glance.'],
    description:
      'See kills, jumps, sovereignty and faction warfare on an EVE Online star map of New Eden. Free, no login needed.',
  },
  '/travel/pilot': {
    title: 'EVE Online pilot lookup and Local scan',
    headline: ['Who is in Local?', 'Paste and see.'],
    description:
      'Look up an EVE Online pilot, or paste Local to see who is in system and how dangerous they are. Free, no login needed.',
  },
  '/contracts/search/items': {
    title: 'EVE Online public contract search',
    headline: ['Search public', 'contracts.'],
    description:
      'Search the items inside EVE Online public contracts and compare the asking price with the market. Free, no login needed.',
  },
  '/contracts/search/courier': {
    title: 'EVE Online courier contracts: find hauling jobs',
    headline: ['Find courier', 'contracts.'],
    description:
      'Find public courier contracts in EVE Online and compare reward, collateral and jumps. Free, no login needed.',
  },
  '/wallet/lp-store': {
    title: 'EVE Online LP store: what loyalty points are worth',
    headline: ['What your LP', 'is worth.'],
    description:
      'Browse EVE Online loyalty point stores by corporation and see the ISK value of each offer. Free, no login needed.',
  },
  '/mining/survey': {
    title: 'EVE Online mining survey: what an ore field is worth',
    headline: ['Paste a survey.', 'Value the field.'],
    description:
      'Paste an EVE Online survey scan to see what the rocks are worth and track the field as you mine it. Free, no login needed.',
  },
  '/help/faq': {
    title: 'Neocom Desk FAQ: EVE Online companion app help',
    headline: ['Questions?', 'Answers.'],
    description:
      'Answers about Neocom Desk, the free EVE Online companion app: logging in, your data, permissions and alerts.',
  },
};

const ALIASES = {
  '/login': '/',
  '/market': '/market/browser',
  '/industry': '/industry/plans',
  '/bpc-contracts': '/industry/sourcing',
  '/ships': '/ships/fittings',
  '/travel': '/travel/route',
  '/pilot-lookup': '/travel/pilot',
  '/share/map': '/travel/map',
  '/wallet/loyalty': '/wallet/lp-store',
};

export const cardImagePath = (path) => `/social/pages/${path.slice(1).replaceAll('/', '-')}.jpg`;

export function searchEntry(path) {
  const target = ALIASES[path] ?? path;
  const canonical = target === '/' || SEARCH_PAGES[target] ? SITE + target : null;
  const page = SEARCH_PAGES[target];
  return {
    canonical,
    card: page && {
      title: `${page.title} — Neocom Desk`,
      description: page.description,
      image: SITE + cardImagePath(target),
      large: true,
    },
  };
}

const STATIC_PAGES = ['/privacy.html', '/terms.html', '/data-credit.html'];

export function sitemapXml(homes) {
  const alternates = [...homes, { code: 'x-default', path: '/' }]
    .map(
      ({ code, path }) => `<xhtml:link rel="alternate" hreflang="${code}" href="${SITE}${path}"/>`
    )
    .join('');
  const urls = [
    ...homes.map(({ path }) => `<loc>${SITE}${path}</loc>${alternates}`),
    ...[...Object.keys(SEARCH_PAGES), ...STATIC_PAGES].map((path) => `<loc>${SITE}${path}</loc>`),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls.map((url) => `  <url>${url}</url>`),
    '</urlset>\n',
  ].join('\n');
}
