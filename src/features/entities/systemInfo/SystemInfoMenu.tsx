import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HeaderMoreMenu, MenuCheckboxItem, MenuItem } from '@/components/ui';
import { MenuKindContext } from '@/components/ui/rowActionsContext';
import { useAvoidSystem } from '@/features/route/useAvoidSystem';
import { ViewRouteMenuItem } from '@/features/travel/ViewRouteMenuItem';

export function SystemInfoMenu({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAvoided, toggle } = useAvoidSystem(systemId);
  return (
    <HeaderMoreMenu size="sm">
      <MenuKindContext.Provider value="dropdown">
        <ViewRouteMenuItem locationId={systemId} />
        <MenuItem onSelect={() => navigate(`/travel/map?system=${systemId}`)}>
          {t('placeInfo.system.showOnMap')}
        </MenuItem>
        <MenuCheckboxItem checked={isAvoided} onCheckedChange={toggle}>
          {t('travel.starMap.panel.avoid')}
        </MenuCheckboxItem>
      </MenuKindContext.Provider>
    </HeaderMoreMenu>
  );
}
