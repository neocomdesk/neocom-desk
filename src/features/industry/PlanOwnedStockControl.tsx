import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { OwnedStockOptions, type OwnedStockOptionsProps } from './OwnedStockOptions';

export function PlanOwnedStockControl(props: OwnedStockOptionsProps) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center text-xs">
      <Popover>
        <PopoverTrigger asChild>
          <Button size="sm" aria-haspopup="dialog">
            {t('industry.ownedControl.label')}
            <Icon.Expanded size={Icon.ICON_SIZE.sm} aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label={t('industry.ownedControl.label')}
          className="w-80 space-y-3 p-3"
        >
          <OwnedStockOptions {...props} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
