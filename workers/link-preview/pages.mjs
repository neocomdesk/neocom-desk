const PAGES = {
  '/characters': ['Characters', 'Every character you fly, in one list.'],
  '/overview': ['Overview', 'Everything that needs you, across your characters.'],
  '/alerts': ['Alerts', 'Alerts for your characters, even with the game closed.'],
  '/skills': ['Skills', 'What you have trained and what is next.'],
  '/skills/trained': ['Trained skills', 'Skills your character has trained.'],
  '/skills/plans': ['Skill plans', 'Plans with time to finish.'],
  '/skills/plans/:planId': ['Skill plan', 'Saved on its owner\u2019s device.'],
  '/skills/compare': ['Compare skills', 'Compare what your characters have trained.'],
  '/skills/certificates': ['Certificates', 'Certificate levels and what is missing.'],
  '/industry': ['Industry', 'Build plans, blueprints and profit.'],
  '/industry/plans/:planId': [
    'Build plan',
    'Materials and costs. Saved on its owner\u2019s device.',
  ],
  '/industry/groups/:groupId': [
    'Build group',
    'Plans built together. Saved on its owner\u2019s device.',
  ],
  '/ships': ['Ships', 'Fittings and the ship tree.'],
  '/ships/fittings/compare': ['Compare fittings', 'Damage, tank and cost side by side.'],
  '/market': ['Market', 'Prices, orders and appraisals.'],
  '/wallet': ['Wallet', 'Balances, journal and loyalty points.'],
  '/wallet/lp-store': ['LP store', 'What loyalty points buy.'],
  '/wallet/lp-store/:corporationId': ['LP store', 'What these loyalty points buy.'],
  '/wallet/loyalty': ['LP store', 'What loyalty points buy.'],
  '/wallet/loyalty/:corporationId': ['LP store', 'What these loyalty points buy.'],
  '/mining': ['Mining and tax', 'Mining records and moon tax.'],
  '/clones': ['Clones', 'Jump clones and implants.'],
  '/planetary-industry': ['Planetary industry', 'Plan chains and watch colonies.'],
  '/planetary-industry/advisor': ['Planetary advisor', 'Improve a colony setup.'],
  '/employment-history': ['Employment history', 'Corporations a character has been in.'],
  '/corp': ['Corporation', 'Corporation tools for members.'],
  '/corp/members': ['Corp members', 'Members and roles. Visible to members.'],
  '/corp/wallet': ['Corp wallet', 'Visible to members with access.'],
  '/corp/assets': ['Corp assets', 'Visible to members with access.'],
  '/corp/assets/*': ['Corp assets', 'Visible to members with access.'],
  '/corp/structures': ['Structures', 'Fuel and timers. Visible to members.'],
  '/corp/moons': ['Moon mining', 'Schedule and tax. Visible to members.'],
  '/corp/srp': ['Ship replacement', 'SRP claims and review. Visible to members.'],
  '/corp/vetting': ['Vetting', 'Applications are reviewed privately.'],
  '/vetting': ['Vetting', 'Send your application. Reviewed privately.'],
  '/srp': ['Ship replacement', 'Claim your losses. Visible to members.'],
  '/assets': ['Assets', 'Find your items across characters.'],
  '/mail': ['Mail', 'Your EVE mail.'],
  '/calendar': ['Calendar', 'Your EVE calendar.'],
  '/fleets': ['Fleets', 'Fleet Ops and sign-ups.'],
  '/fleets/stats': ['Fleet stats', 'Attendance across ops.'],
  '/fleets/payouts': ['Fleet payouts', 'Shares from Fleet Ops.'],
  '/fleets/:opId': ['Fleet Op', 'Details and sign-up.'],
  '/communities': ['Communities', 'Share fits, plans and pledges.'],
  '/contracts': ['Contracts', 'Your contracts and public contract search.'],
  '/bpc-contracts': ['Blueprint copies', 'Public contracts selling blueprint copies.'],
  '/contacts': ['Contacts', 'Contacts and standings.'],
  '/travel': ['Travel', 'Routes, star map, pilot lookup and battle reports.'],
  '/battle/:system/:when': ['Battle report', 'Who fought, what they lost and the ISK total.'],
  '/travel/battles': ['Battle reports', 'Open any fight from a kill link.'],
  '/travel/battles/:system/:when': [
    'Battle report',
    'Who fought, what they lost and the ISK total.',
  ],
  '/pilot-lookup': ['Pilot lookup', 'Public record and threat level.'],
  '/settings': ['Settings', 'Settings stay on your device.'],
  '/settings/shortcuts': ['Help', 'Keyboard shortcuts.'],
  '/settings/faq': ['Help', 'Frequently asked questions.'],
  '/settings/help': ['Help', 'Guides and videos.'],
  '/settings/:tab': ['Settings', 'Settings stay on your device.'],
  '/help': ['Help', 'Shortcuts, videos and FAQ.'],
  '/help/:tab': ['Help', 'Shortcuts, videos and FAQ.'],
  '/login': ['Log in', 'Log in with EVE Online.'],
  '/s/:shareId': ['Shared from Neocom Desk', 'Open it to see what was shared.'],
  '/share/:shareId': ['Shared from Neocom Desk', 'Open it to see what was shared.'],
  '/share/fitting': ['Shared fitting', 'Open it for modules and stats.'],
  '/share/appraisal': ['Appraisal', 'Paste items to price them.'],
  '/share/dscan': ['Directional scan', 'Paste a scan to read it.'],
  '/share/local': ['Local scan', 'Paste Local to see who is in system.'],
  '/share/map': ['Star map', 'New Eden at a glance.'],
  '/share/fleet/:opId': ['Fleet Op', 'Details and sign-up.'],
  '/survey': ['Start a mining survey', 'Paste a survey scan. No account needed.'],
  '/apply/:corpId': ['Apply to a corporation', 'Send your application.'],
  '/communities/join/:code': ['Community invite', 'Log in with EVE to see and accept.'],
  '/corp-tax-book/verify/:token': ['Private link', 'Meant for one person. Do not forward.'],
  '/corp-tax-book/remove-now/:code': ['Private link', 'Meant for one person. Do not forward.'],
  '/discord/link/:token': ['Private link', 'Meant for one person. Do not forward.'],
};

const TAB_PARENTS = [
  '/industry',
  '/ships',
  '/market',
  '/wallet',
  '/mining',
  '/planetary-industry',
  '/corp/members',
  '/corp/moons',
  '/corp/srp',
  '/corp/vetting',
  '/contacts',
  '/contracts',
  '/travel',
  '/assets',
];

const match = (pattern, path) => {
  const want = pattern.split('/');
  const have = path.split('/');
  if (want.at(-1) === '*')
    return (
      have.length >= want.length &&
      match(want.slice(0, -1).join('/'), have.slice(0, want.length - 1).join('/'))
    );
  return (
    want.length === have.length && want.every((part, i) => part.startsWith(':') || part === have[i])
  );
};

const ASSET_FILE = /\.(?:js|css|map|json|png|jpe?g|svg|webp|woff2?|ico|txt|wasm|webmanifest)$/;

export const PAGE_PATTERNS = Object.keys(PAGES);
export const trimPath = (pathname) => pathname.replace(/\/+$/, '') || '/';

export function pageCard(pathname) {
  const path = trimPath(pathname);
  if (path === '/' || ASSET_FILE.test(path)) return null;
  const found =
    PAGE_PATTERNS.find((p) => !p.includes(':') && p === path) ??
    PAGE_PATTERNS.find((p) => match(p, path)) ??
    [...TAB_PARENTS].sort((a, b) => b.length - a.length).find((p) => path.startsWith(`${p}/`));
  if (!found) return null;
  const [title, description] = PAGES[found];
  return { title: `${title} \u00b7 Neocom Desk`, description };
}
