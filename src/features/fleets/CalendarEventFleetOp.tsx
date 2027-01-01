import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  buttonClassName,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  useOpenAfterMenu,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { opState } from '@/engine/fleets/ops';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { useFleetCommand } from './fleetCommandStore';
import { changeOp, useFleetOps } from './fleetStore';

interface CalendarEventFleetOpProps {
  eventId: number;
  title: string;
  startsAt: number;
  onLeave: () => void;
}

export function CalendarEventFleetOp({
  eventId,
  title,
  startsAt,
  onLeave,
}: CalendarEventFleetOpProps) {
  const { t } = useTranslation();
  const ops = useFleetOps();
  const afterMenu = useOpenAfterMenu();
  const focusAfterCommit = useFocusAfterCommit();
  const openOpRef = useRef<HTMLAnchorElement>(null);
  if (!ops) return null;

  const linked = ops.filter((op) => op.calendarEventId === eventId);
  const linkable = ops.filter((op) => op.calendarEventId === null && opState(op) === 'planned');
  const fleetIcon = (
    <Icon.NavFleets size={Icon.ICON_SIZE.sm} className="shrink-0" aria-hidden="true" />
  );

  function makeOp() {
    onLeave();
    useFleetCommand.getState().run({
      kind: 'new',
      initial: { name: title, startsAt, calendarEventId: eventId },
    });
  }

  function linkOp(opId: string) {
    void changeOp(opId, () => ({ calendarEventId: eventId }));
    focusAfterCommit(openOpRef);
  }

  if (linked.length > 0) {
    return linked.map((op, index) => (
      <Link
        key={op.id}
        ref={index === 0 ? openOpRef : undefined}
        to={`/fleets/${op.id}`}
        onClick={onLeave}
        className={buttonClassName({ size: 'sm', className: 'max-w-full min-w-0' })}
      >
        {fleetIcon}
        <span className="truncate">{t('fleets.integrations.openOp', { name: op.name })}</span>
      </Link>
    ));
  }

  if (linkable.length === 0) {
    return (
      <Button size="sm" onClick={makeOp}>
        {fleetIcon}
        {t('fleets.integrations.makeFromEvent')}
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm">
          {fleetIcon}
          {t('fleets.integrations.eventHeading')}
          <Icon.Expanded size={Icon.ICON_SIZE.sm} aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-w-80"
        onCloseAutoFocus={afterMenu.onCloseAutoFocus}
      >
        <DropdownMenuItem onSelect={() => afterMenu.run(makeOp)}>
          {t('fleets.integrations.makeFromEvent')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('fleets.integrations.linkToOp')}</DropdownMenuLabel>
        {linkable.map((op) => (
          <DropdownMenuItem
            key={op.id}
            onSelect={() => afterMenu.run(() => linkOp(op.id), { keepFocus: true })}
          >
            {op.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
