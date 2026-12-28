import { Navigate, useLocation } from 'react-router-dom';
import { TRAVEL_TABS } from '@/app/pageTabs';
import { tabPath } from '@/lib/pageTabs';

export function SharedStarMap() {
  const params = new URLSearchParams(useLocation().search);
  params.delete('follow');
  return (
    <Navigate to={{ pathname: tabPath(TRAVEL_TABS, 'map'), search: params.toString() }} replace />
  );
}
