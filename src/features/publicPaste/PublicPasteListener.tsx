import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Toast } from '@/components/ui';
import { isTypingTarget } from '@/lib/shortcuts';
import { SKILL_PLANS_PATH } from '@/app/pasteRouting';
import { MARKET_TABS, TRAVEL_TABS } from '@/app/pageTabs';
import { tabPath } from '@/lib/pageTabs';
import type {
  BattleLinkState,
  MarketAppraiseState,
  PilotListState,
  SkillPlanImportState,
  SurveyScanState,
} from '@/lib/shortcuts';

const MAX_PASTE_CHARS = 20_000;

export function PublicPasteListener() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [notice, setNotice] = useState<string | null>(null);
  const latestPaste = useRef(0);

  useEffect(() => {
    let alive = true;
    async function onPaste(event: ClipboardEvent) {
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      if (event.target instanceof Element && event.target.closest('[role="dialog"]')) return;
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (text.trim() === '') return;
      const id = ++latestPaste.current;
      if (text.length > MAX_PASTE_CHARS) {
        setNotice(t('publicPaste.unreadable'));
        return;
      }
      const { routePublicPaste } = await import('./routePublicPaste');
      const result = await routePublicPaste(text);
      if (!alive || id !== latestPaste.current) return;
      if (result.kind === 'fitting') {
        void navigate(`/share/fitting?${new URLSearchParams({ f: result.code }).toString()}`);
      } else if (result.kind === 'appraisal') {
        void navigate(tabPath(MARKET_TABS, 'appraisal'), {
          state: { appraiseText: result.text } satisfies MarketAppraiseState,
        });
      } else if (result.kind === 'survey') {
        void navigate('/survey', {
          state: { surveyScanText: result.text } satisfies SurveyScanState,
        });
      } else if (result.kind === 'battle') {
        void navigate(tabPath(TRAVEL_TABS, 'battles'), {
          state: { battleLinkText: result.text } satisfies BattleLinkState,
        });
      } else if (result.kind === 'dscan' || result.kind === 'local') {
        void navigate(tabPath(TRAVEL_TABS, 'pilot'), {
          state: { pilotListText: result.text } satisfies PilotListState,
        });
      } else if (result.kind === 'skillPlan') {
        void navigate(SKILL_PLANS_PATH, {
          state: { skillPlanImportText: result.text } satisfies SkillPlanImportState,
        });
      } else {
        setNotice(t('publicPaste.unreadable'));
      }
    }
    const listener = (event: ClipboardEvent) => void onPaste(event);
    document.addEventListener('paste', listener);
    return () => {
      alive = false;
      document.removeEventListener('paste', listener);
    };
  }, [navigate, t]);

  return notice === null ? null : <Toast message={notice} onClose={() => setNotice(null)} />;
}
