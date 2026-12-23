import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { DEFAULT_LANGUAGE } from '@/i18n/languages';
import { useDocumentTitleNameStore } from './documentTitleName';
import { readSignedInShellHint } from './signedInShellHint';
import { useRouteTitle } from './useRouteTitle';

function servedSearchTitle(): { path: string; title: string } | null {
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical || readSignedInShellHint()) return null;
  return { path: new URL(canonical.href).pathname, title: document.title };
}

export function DocumentTitleTracker(): null {
  const { i18n } = useTranslation();
  const { pathname } = useLocation();
  const [served] = useState(servedSearchTitle);
  const openName = useDocumentTitleNameStore((state) => state.name);
  const routeTitle = useRouteTitle(openName);
  const keepServed =
    served?.path === pathname && openName === null && i18n.language === DEFAULT_LANGUAGE;
  const title = keepServed ? served.title : routeTitle;

  useEffect(() => {
    document.title = title;
  }, [title]);

  return null;
}
